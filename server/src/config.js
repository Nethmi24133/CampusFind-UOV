import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production');
}

const env = (name) => (process.env[name] || '').trim();

export const config = {
  isProduction,
  port: Number(process.env.PORT) || 5000,
  // Number of proxies in front of the server, so rate limits count each visitor's own IP.
  // 0 = none (local development). Hosting platforms such as Vercel need at least 1.
  trustProxy: Number(process.env.TRUST_PROXY) || (isProduction ? 1 : 0),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: '7d',
  cookieMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
  cookieSecure: isProduction && process.env.COOKIE_SECURE !== 'false',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@campusfind.local').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin123!',
  uploadDir: path.join(SERVER_ROOT, 'uploads'),
  clientDist: path.resolve(SERVER_ROOT, '..', 'client', 'dist'),
  // Photos live in Firestore documents (1 MB limit); the browser shrinks them before upload.
  maxUploadBytes: 900 * 1024,
  // Outgoing e-mail (password-reset codes). Leave empty in development: the code is then
  // printed in the server terminal instead of being e-mailed.
  smtp: {
    host: env('SMTP_HOST'),
    port: Number(env('SMTP_PORT')) || 587,
    secure: env('SMTP_SECURE') === 'true',
    user: env('SMTP_USER'),
    // Gmail shows app passwords as "abcd efgh ijkl mnop" - the spaces are not part of the password
    pass: env('SMTP_HOST').includes('gmail') ? env('SMTP_PASS').replace(/\s+/g, '') : env('SMTP_PASS'),
    from: env('SMTP_FROM'),
  },
  firebase: {
    projectId: env('FIREBASE_PROJECT_ID'),
    clientEmail: env('FIREBASE_CLIENT_EMAIL'),
    privateKey: env('FIREBASE_PRIVATE_KEY'),
    serviceAccountPath: env('FIREBASE_SERVICE_ACCOUNT_PATH')
      ? path.resolve(SERVER_ROOT, env('FIREBASE_SERVICE_ACCOUNT_PATH'))
      : '',
    storageBucket: env('FIREBASE_STORAGE_BUCKET'),
    emulatorHost: env('FIRESTORE_EMULATOR_HOST'),
  },
};

export const CAMPUS_LOCATIONS = [
  'Main Library',
  'Faculty of Applied Science',
  'Faculty of Business Studies',
  'Faculty of Technological Studies',
  'ICT Centre',
  'Administration Building',
  'Auditorium',
  'Cafeteria',
  'Hostel Area',
  'Sports Ground',
  'Other',
];

export const CATEGORIES = [
  'Wallet / Purse',
  'Phone / Electronics',
  'ID / Cards',
  'Keys',
  'Books / Notes',
  'Bag',
  'Clothing',
  'Other',
];

export const ITEM_TYPES = ['lost', 'found'];
export const ITEM_STATUSES = ['open', 'claim_pending', 'return_authorized', 'returned'];
