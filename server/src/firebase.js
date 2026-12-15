import fs from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { config } from './config.js';

function buildOptions() {
  const fb = config.firebase;
  const options = {};
  if (fb.storageBucket) options.storageBucket = fb.storageBucket;

  // Local emulator: no credentials needed, only a project id.
  if (fb.emulatorHost) {
    options.projectId = fb.projectId || 'campusfind-local';
    return options;
  }

  if (fb.serviceAccountPath) {
    if (!fs.existsSync(fb.serviceAccountPath)) {
      throw new Error(
        `Service account file not found: ${fb.serviceAccountPath}\n` +
          'Download it from Firebase Console > Project settings > Service accounts.'
      );
    }
    const json = JSON.parse(fs.readFileSync(fb.serviceAccountPath, 'utf8'));
    options.credential = cert(json);
    options.projectId = json.project_id;
    return options;
  }

  if (fb.projectId && fb.clientEmail && fb.privateKey) {
    options.credential = cert({
      projectId: fb.projectId,
      clientEmail: fb.clientEmail,
      // .env files store newlines as the two characters \n
      privateKey: fb.privateKey.replace(/\\n/g, '\n'),
    });
    options.projectId = fb.projectId;
    return options;
  }

  throw new Error(
    'Firebase is not configured. In server/.env set FIREBASE_SERVICE_ACCOUNT_PATH ' +
      '(or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY), ' +
      'or FIRESTORE_EMULATOR_HOST for the local emulator.'
  );
}

if (!getApps().length) initializeApp(buildOptions());

export const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

export const getBucket = () => getStorage().bucket();

/** Fails fast with a clear error when Firestore cannot be reached. */
export async function checkFirestore() {
  await db.collection('users').limit(1).get();
}
