import { config } from './config.js';

async function main() {
  try {
    // Imported here so a missing/invalid Firebase setup produces a friendly message.
    const { checkFirestore } = await import('./firebase.js');
    await checkFirestore();
    console.log(
      config.firebase.emulatorHost
        ? `Firestore connected (emulator at ${config.firebase.emulatorHost})`
        : 'Firestore connected'
    );
  } catch (err) {
    console.error('\nCould not connect to Firebase Firestore.');
    console.error(err.message);
    console.error('\nCheck server/.env (see .env.example) and that Firestore is created in your Firebase project.\n');
    process.exit(1);
  }

  const { ensureAdmin } = await import('./seedAdmin.js');
  const { createApp } = await import('./app.js');
  await ensureAdmin();

  createApp().listen(config.port, () => {
    console.log(`CampusFind API running on http://localhost:${config.port}`);
  });
}

main();
