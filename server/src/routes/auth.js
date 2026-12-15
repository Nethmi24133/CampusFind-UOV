import { Router } from 'express';
import bcrypt from 'bcryptjs';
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

export default router;
