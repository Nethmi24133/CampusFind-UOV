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

  const { mailConfigured } = await import('./utils/mailer.js');
  console.log(
    mailConfigured()
      ? `Password-reset e-mail: SMTP ready (${config.smtp.host})`
      : config.isProduction
        ? 'WARNING: SMTP is not configured - password-reset e-mails cannot be sent (see PASSWORD_RESET_SETUP.md).'
        : 'Password-reset e-mail: SMTP not configured -> reset codes will be printed in this terminal (development mode).'
  );

  createApp().listen(config.port, () => {
    console.log(`CampusFind API running on http://localhost:${config.port}`);
  });
}

main();
