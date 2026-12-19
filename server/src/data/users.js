import { db } from '../firebase.js';
import { HttpError, nowIso } from '../utils/http.js';
import { fromDoc } from './helpers.js';

const users = () => db.collection('users');

/** Safe public shape of a user (never includes the password hash). */
export function serializeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    studentId: user.studentId || null,
    role: user.role,
  };
}

export async function getUserById(id) {
  if (!id) return null;
  return fromDoc(await users().doc(String(id)).get());
}

export async function findUserByEmail(email) {
  const snap = await users().where('email', '==', email).limit(1).get();
  return snap.empty ? null : fromDoc(snap.docs[0]);
}

/**
 * Creates a user. Email and student ID must be unique, so the check and the
 * write happen inside one transaction.
 */
export async function createUser({ name, studentId, email, passwordHash, role = 'student' }) {
  const ref = users().doc();
  const data = { name, email, passwordHash, role, createdAt: nowIso() };
  if (studentId) data.studentId = studentId;

  await db.runTransaction(async (tx) => {
    const lookups = [tx.get(users().where('email', '==', email).limit(1))];
    if (studentId) lookups.push(tx.get(users().where('studentId', '==', studentId).limit(1)));
    const results = await Promise.all(lookups);
    if (results.some((snap) => !snap.empty)) {
      throw new HttpError(409, 'That email or student ID is already registered.');
    }
    tx.create(ref, data);
  });

  return { id: ref.id, ...data };
}

/** Ids of all administrators (used for notifications). */
export async function listAdminIds() {
  const snap = await users().where('role', '==', 'admin').get();
  return snap.docs.map((d) => d.id);
}
