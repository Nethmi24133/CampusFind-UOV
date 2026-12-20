import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { createUser, findUserByEmail, serializeUser } from '../data/users.js';
import { clearAuthCookie, optionalAuth, setAuthCookie, signToken } from '../middleware/auth.js';
import { HttpError, asyncHandler, assertMax } from '../utils/http.js';
import { config } from '../config.js';
import { mailConfigured, passwordResetEmail, sendMail } from '../utils/mailer.js';
import {
  RESET_CODE_MINUTES,
  issueResetCode,
  resetPasswordWithCode,
  verifyResetCode,
} from '../data/passwordResets.js';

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

// One rule for every new password (registration and reset).
const PASSWORD_MIN = 8;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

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
    if (password.length < PASSWORD_MIN) {
      throw new HttpError(400, `Password must be at least ${PASSWORD_MIN} characters.`);
    }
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

// ---------------------------------------------------------------------------
// Forgot password: e-mail a 6-digit code -> verify the code -> choose a new password.
// There is no "change password" page: a student who knows the password can simply log in,
// and a student who forgot it uses this flow.
// ---------------------------------------------------------------------------

// Strict limits: each request can send an e-mail or test a code.
const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again in a few minutes.' },
});
const codeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again in a few minutes.' },
});

// The same message for every failure, so nobody can use this page to find out which e-mails are registered.
const BAD_CODE = 'That code is incorrect or has expired. Check your e-mail or request a new code.';

const readEmail = (body) => {
  const email = str(body.email).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  return email;
};
const readCode = (body) => {
  const code = str(body.code);
  if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'Please enter the 6-digit code.');
  return code;
};

// POST /api/auth/forgot-password   body: { email }
router.post(
  '/forgot-password',
  forgotLimiter,
  asyncHandler(async (req, res) => {
    const email = readEmail(req.body);
    const sendable = mailConfigured();
    if (!sendable && config.isProduction) {
      throw new HttpError(503, 'Password reset e-mail is not set up yet. Please contact the administrator.');
    }

    const user = await findUserByEmail(email);
    const code = user ? await issueResetCode(user.id) : null; // null: unknown e-mail, or a code was sent <1 min ago

    if (user && code) {
      const mail = passwordResetEmail({ name: user.name, code, minutes: RESET_CODE_MINUTES });
      if (sendable) {
        try {
          await sendMail({ to: email, ...mail });
        } catch (err) {
          console.error('[password reset] could not send e-mail:', err.message);
        }
      } else {
        // development only (production is rejected above): show the code in the server terminal
        console.log(`\n[password reset - DEV] code for ${email}: ${code}\n`);
      }
    }

    res.json({
      message: `If an account exists for ${email}, a 6-digit code has been sent. It expires in ${RESET_CODE_MINUTES} minutes.`,
      ...(sendable ? {} : { devNote: 'SMTP is not configured, so the code was printed in the server terminal.' }),
    });
  })
);

// POST /api/auth/verify-reset-code   body: { email, code }   (step 2: does not use the code up)
router.post(
  '/verify-reset-code',
  codeLimiter,
  asyncHandler(async (req, res) => {
    const email = readEmail(req.body);
    const code = readCode(req.body);

    const user = await findUserByEmail(email);
    const result = user ? await verifyResetCode({ userId: user.id, code }) : { ok: false };
    if (!result.ok) throw new HttpError(400, BAD_CODE);

    res.json({ ok: true });
  })
);

// POST /api/auth/reset-password   body: { email, code, password }   (step 3)
router.post(
  '/reset-password',
  codeLimiter,
  asyncHandler(async (req, res) => {
    const email = readEmail(req.body);
    const code = readCode(req.body);
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (password.length < PASSWORD_MIN) {
      throw new HttpError(400, `Password must be at least ${PASSWORD_MIN} characters.`);
    }
    assertMax(password, 200, 'Password');

    const user = await findUserByEmail(email);
    const result = user
      ? await resetPasswordWithCode({ userId: user.id, code, passwordHash: await bcrypt.hash(password, 10) })
      : { ok: false };
    if (!result.ok) throw new HttpError(400, BAD_CODE);

    clearAuthCookie(res);
    res.json({ message: 'Password reset successfully. Please log in with your new password.' });
  })
);

export default router;
