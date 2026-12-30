// Sets the administrator's password to ADMIN_PASSWORD from server/.env.
// Run with:  npm run reset:admin --prefix server
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { db } from './firebase.js';
import { findUserByEmail } from './data/users.js';

const password = config.adminPassword;
if (password === 'Admin123!' || password.length < 12) {
  console.error('Set a new ADMIN_PASSWORD (12 or more characters) in server/.env first.');
  process.exit(1);
}

const admin = await findUserByEmail(config.adminEmail);
if (!admin || admin.role !== 'admin') {
  console.error(`No administrator account found for ${config.adminEmail}.`);
  process.exit(1);
}

await db.collection('users').doc(admin.id).update({ passwordHash: await bcrypt.hash(password, 10) });
console.log(`Password updated for ${config.adminEmail}.`);
process.exit(0);
