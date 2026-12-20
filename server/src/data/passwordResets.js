import crypto from 'node:crypto';
import { db } from '../firebase.js';
import { config } from '../config.js';
import { nowIso } from '../utils/http.js';

/**
 * Password reset by e-mail code.
 *
 *  - one document per user in `passwordResets` (document id = user id), so a new code replaces the old one
 *  - the 6-digit code is never stored: only an HMAC of it (needs the server secret, so a copy of the
 *    database alone cannot be used to find the code)
 *  - the code expires after 10 minutes, allows 5 wrong guesses, and works once
 */
export const RESET_CODE_MINUTES = 10;
const CODE_TTL_MS = RESET_CODE_MINUTES * 60 * 1000;
const RESEND_WAIT_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

const resets = () => db.collection('passwordResets');
const users = () => db.collection('users');

const hashCode = (userId, code) =>
  crypto.createHmac('sha256', config.jwtSecret).update(`${userId}:${code}`).digest('hex');

function sameHash(a, b) {
  const x = Buffer.from(String(a), 'hex');
  const y = Buffer.from(String(b), 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Creates a new code for the user. Returns the code, or null when a code was sent less than
 * a minute ago (the caller then silently sends nothing - this also stops e-mail flooding).
 */
export async function issueResetCode(userId) {
  const ref = resets().doc(userId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    if (snap.exists && now - snap.data().sentAt < RESEND_WAIT_MS) return null;

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    tx.set(ref, { codeHash: hashCode(userId, code), expiresAt: now + CODE_TTL_MS, attempts: 0, sentAt: now });
    return code;
  });
}

/** Decide what a submitted code means. Pure: reads the stored record, changes nothing. */
function judge(record, userId, code) {
  if (!record) return 'invalid';
  if (record.expiresAt < Date.now()) return 'expired';
  if (record.attempts >= MAX_ATTEMPTS) return 'locked';
  return sameHash(record.codeHash, hashCode(userId, code)) ? 'ok' : 'wrong';
}

/**
 * Checks the code. consume=false: only verify (step 2 of the reset page).
 * consume=true: also set the new password and use the code up, atomically (step 3).
 * Returns { ok: true } or { ok: false, reason }.
 * (A wrong guess must be COUNTED, so failures are returned, not thrown - a throw would roll back.)
 */
async function checkCode({ userId, code, passwordHash = null }) {
  const ref = resets().doc(userId);
  const userRef = users().doc(userId);

  return db.runTransaction(async (tx) => {
    const [snap, userSnap] = await Promise.all([tx.get(ref), tx.get(userRef)]);
    const record = snap.exists ? snap.data() : null;
    const verdict = userSnap.exists ? judge(record, userId, code) : 'invalid';

    if (verdict === 'ok') {
      if (passwordHash) {
        // new password + code used up in ONE transaction; old login sessions stop working
        tx.update(userRef, { passwordHash, passwordChangedAt: nowIso() });
        tx.delete(ref);
      }
      return { ok: true };
    }

    if (verdict === 'wrong') tx.update(ref, { attempts: record.attempts + 1 });
    else if (verdict === 'expired') tx.delete(ref);
    return { ok: false, reason: verdict };
  });
}

export const verifyResetCode = ({ userId, code }) => checkCode({ userId, code });
export const resetPasswordWithCode = ({ userId, code, passwordHash }) =>
  checkCode({ userId, code, passwordHash });
