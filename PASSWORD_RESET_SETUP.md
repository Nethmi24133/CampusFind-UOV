# CampusFind password reset setup

This update adds:
- `Forgot password?` on the login page, using a one-time reset token emailed to the account address.
- A reset page at `/reset-password`.
- An authenticated Change Password page linked in the navigation.
- Reset tokens are stored as SHA-256 hashes, expire after 30 minutes, and can only be used once. Passwords are stored with bcrypt.

## 1. Install the new server dependency

From the project root:

```powershell
cd server
npm install
```

The server now uses `nodemailer` for SMTP email delivery.

## 2. Configure SMTP

Edit `server/.env` and add values from your SMTP provider. Do not share this file or commit it.

```env
APP_URL=http://localhost:5173
SMTP_HOST=your-provider-smtp-host
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASS=your-smtp-password-or-app-password
SMTP_FROM=CampusFind <verified-sender@your-domain.com>
```

For production, set `APP_URL` to your deployed website URL and use your provider's verified sender address. Gmail typically requires an App Password with 2-Step Verification; do not use your normal Gmail password.

## 3. Run the app

From the project root:

```powershell
npm run dev
```

## 4. Test

- Login page -> Forgot password? -> enter a registered email -> open the email link -> set a new password.
- While logged in, use Change Password in the navigation. The user must provide the current password; after a successful change they are logged out and must log in again.

If SMTP is not configured, the forgot-password endpoint returns a configuration error for an existing account. Configure SMTP before testing email reset.

## Important security notes

- Keep `server/.env` and `server/serviceAccountKey.json` private. They are intentionally not included in this source archive; copy your own local versions into the project.
- Verify the service account belongs to the Firebase project you intend to use.
- Never expose SMTP credentials, Firebase private keys, or passwords in screenshots or chat.
