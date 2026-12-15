import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { createUser, findUserByEmail } from './data/users.js';

/** Creates the administrator account if it does not exist yet. */
export async function ensureAdmin() {
  if (await findUserByEmail(config.adminEmail)) return false;

  await createUser({
    name: 'CampusFind Administrator',
    email: config.adminEmail,
    passwordHash: await bcrypt.hash(config.adminPassword, 10),
    role: 'admin',
  });
  console.log(`Admin account created: ${config.adminEmail}`);
  return true;
}

// Allow running directly:  npm run seed:admin
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { checkFirestore } = await import('./firebase.js');
  await checkFirestore();
  const created = await ensureAdmin();
  if (!created) console.log(`Admin already exists: ${config.adminEmail}`);
  process.exit(0);
}
