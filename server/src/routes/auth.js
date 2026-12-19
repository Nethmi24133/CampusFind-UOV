import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { db } from '../firebase.js';
import { requireAuth } from '../middleware/auth.js';
import { config } from '../config.js';
import rateLimit from 'express-rate-limit';
import { createUser, findUserByEmail, serializeUser } from '../data/users.js';
import { clearAuthCookie, optionalAuth, setAuthCookie, signToken } from '../middleware/auth.js';
import { HttpError, asyncHandler, assertMax } from '../utils/http.js';

const router = Router();

// Slows down password guessing.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again in a few minutes.' },
});

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// POST /api/auth/register
router.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const name = str(req.body.name);
    const studentId = str(req.body.studentId).toUpperCase();
    const email = str(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name || !studentId || !email || !password) throw new HttpError(400, 'Please fill in all fields.');
    assertMax(name, 100, 'Name');
    assertMax(studentId, 30, 'Student ID');
    assertMax(email, 150, 'Email');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
    if (password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters.');
    assertMax(password, 200, 'Password');

    const passwordHash = await bcrypt.hash(password, 10);
    await createUser({ name, studentId, email, passwordHash, role: 'student' }); // 409 if already used

    res.status(201).json({ message: 'Account created successfully. Please log in.' });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const email = str(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    const user = email ? await findUserByEmail(email) : null;
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) throw new HttpError(401, 'Invalid email or password.');

    setAuthCookie(res, signToken(user));
    res.json({ message: 'Welcome to CampusFind.', user: serializeUser(user) });
  })
);

// POST /api/auth/logout
router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'You have been logged out.' });
});

// GET /api/auth/me  -> current user, or null when logged out
router.get('/me', optionalAuth, (req, res) => {
  res.json({ user: req.user ? serializeUser(req.user) : null });
});


// Password reset: one-time, hashed, expiring token delivered by SMTP email.
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
router.post('/forgot-password', resetLimiter, asyncHandler(async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  const generic = 'If an account exists for that email, a password reset link has been sent.';
  const user = await findUserByEmail(email);
  if (user) {
    if (!config.smtp.host || !config.smtp.user || !config.smtp.pass || !config.smtp.from) {
      throw new HttpError(503, 'Password reset email is not configured yet. Please contact the administrator.');
    }
    const raw = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
    const expiresAt = Date.now() + 30 * 60 * 1000;
    await db.collection('passwordResets').doc(tokenHash).set({ userId: user.id, email, expiresAt, used: false, createdAt: Date.now() });
    const transporter = nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure, auth: { user: config.smtp.user, pass: config.smtp.pass } });
    const base = (config.appUrl || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const link = `${base}/reset-password?token=${raw}`;
    await transporter.sendMail({ from: config.smtp.from, to: email, subject: 'CampusFind password reset', text: `Use this link within 30 minutes to reset your CampusFind password: ${link}\nIf you did not request this, ignore this email.` });
  }
  res.json({ message: generic });
}));

router.post('/reset-password', resetLimiter, asyncHandler(async (req, res) => {
  const token = str(req.body.token);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!token || token.length > 200) throw new HttpError(400, 'Invalid or expired reset link.');
  if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Password must be 8-200 characters.');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const ref = db.collection('passwordResets').doc(tokenHash);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(400, 'Invalid or expired reset link.');
  const reset = snap.data();
  if (reset.used || reset.expiresAt < Date.now()) throw new HttpError(400, 'Invalid or expired reset link.');
  const passwordHash = await bcrypt.hash(password, 12);
  await db.runTransaction(async tx => {
    const fresh = await tx.get(ref);
    if (!fresh.exists || fresh.data().used || fresh.data().expiresAt < Date.now()) throw new HttpError(400, 'Invalid or expired reset link.');
    tx.update(db.collection('users').doc(reset.userId), { passwordHash });
    tx.update(ref, { used: true, usedAt: Date.now() });
  });
  res.json({ message: 'Password reset successfully. Please log in.' });
}));

router.post('/change-password', requireAuth, authLimiter, asyncHandler(async (req, res) => {
  const current = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  const next = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
  if (next.length < 8 || next.length > 200) throw new HttpError(400, 'New password must be 8-200 characters.');
  const user = await findUserByEmail(req.user.email);
  if (!user || !(await bcrypt.compare(current, user.passwordHash))) throw new HttpError( current ? 400 : 400, 'Current password is incorrect.');
  await db.collection('users').doc(user.id).update({ passwordHash: await bcrypt.hash(next, 12) });
  clearAuthCookie(res);
  res.json({ message: 'Password changed. Please log in again.' });
}));

export default router;
