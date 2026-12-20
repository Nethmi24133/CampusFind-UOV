import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { getUserById } from '../data/users.js';
import { HttpError, asyncHandler } from '../utils/http.js';

export const COOKIE_NAME = 'campusfind_token';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true, // JavaScript in the browser can never read the token
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.cookieMaxAgeMs,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
  });
}

async function loadUser(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await getUserById(payload.sub);
    // A password reset logs the account out everywhere: older sessions are refused.
    if (user?.passwordChangedAt && payload.iat < Math.floor(Date.parse(user.passwordChangedAt) / 1000)) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

/** Attaches req.user when logged in, but never blocks the request. */
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  req.user = await loadUser(req);
  next();
});

/** Any logged-in user. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  req.user = await loadUser(req);
  if (!req.user) throw new HttpError(401, 'Please log in first.');
  next();
});

/** Logged-in student (administrators cannot report or claim items). */
export const requireStudent = asyncHandler(async (req, _res, next) => {
  req.user = await loadUser(req);
  if (!req.user || req.user.role !== 'student') {
    throw new HttpError(401, 'Please log in with a student account to continue.');
  }
  next();
});

/** Logged-in administrator. */
export const requireAdmin = asyncHandler(async (req, _res, next) => {
  req.user = await loadUser(req);
  if (!req.user) throw new HttpError(401, 'Administrator access only.');
  if (req.user.role !== 'admin') throw new HttpError(403, 'Administrator access only.');
  next();
});
