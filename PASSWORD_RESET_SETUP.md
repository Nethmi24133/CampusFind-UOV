# Forgot password: e-mail code setup

CampusFind has **no "change password" page**. Instead:

- A student who knows the password just logs in.
- A student who **forgot** it uses **Login → "Forgot password?"**:
  1. enter the account e-mail → a **6-digit code** is e-mailed,
  2. enter the code → it is verified,
  3. choose a new password (minimum 8 characters) → back to the login page.

The code expires after **10 minutes**, can be used **once**, allows **5 wrong guesses**, and a new code can be requested once per minute.
After a reset, every old login session of that account stops working.

## A. Try it without any e-mail account (development)

If `SMTP_*` is empty in `server/.env`, nothing is e-mailed. The server **prints the code in the terminal** where `npm run dev` runs:

```text
[password reset - DEV] code for student@gmail.com: 482916
```

Type that code on the website. This is only for development; in production (`NODE_ENV=production`) the server refuses to run the reset without SMTP.

## B. Send real e-mails with Gmail (step by step)

Use a Gmail address made for the project (for example `campusfind.uov@gmail.com`), not your personal one.

1. Open <https://myaccount.google.com/security> and turn on **2-Step Verification** (required by Google).
2. Open <https://myaccount.google.com/apppasswords>.
3. Name it `CampusFind` and click **Create**. Google shows a 16-letter **app password** (like `abcd efgh ijkl mnop`). Copy it. This is **not** your normal Gmail password.
4. Add these lines to `server/.env` (spaces in the app password are fine):

   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=campusfind.uov@gmail.com
   SMTP_PASS=abcd efgh ijkl mnop
   SMTP_FROM=CampusFind <campusfind.uov@gmail.com>
   ```

5. Stop the server (`Ctrl + C`) and start it again with `npm run dev`. The terminal must say:

   ```text
   Password-reset e-mail: SMTP ready (smtp.gmail.com)
   ```

6. Test: Login → **Forgot password?** → enter a registered student e-mail → check the inbox (and **Spam**) for "Your CampusFind password reset code".

Other providers (Outlook, Brevo, SendGrid, university mail) work too: use their SMTP host, port (`465` + `SMTP_SECURE=true`, or `587` + `SMTP_SECURE=false`), user and password.

## Troubleshooting

| Problem | Fix |
|---|---|
| Terminal says `Invalid login` / `535` | You used the normal Gmail password. Create an **app password** (step 3). |
| No e-mail arrives | Check Spam. Wait 60 seconds before asking again. Look at the server terminal for `[password reset] could not send e-mail:`. |
| "Password reset e-mail is not set up yet" | `NODE_ENV=production` but `SMTP_*` is empty. Fill them in. |
| Changed `.env` but nothing changed | Restart the server. `.env` is read only when it starts. |

## Security notes

- The code is never stored: only a keyed hash (HMAC with `JWT_SECRET`). Keep `JWT_SECRET` private and long.
- The page gives the **same answer** for registered and unknown e-mails, so it cannot be used to find out who has an account.
- Never share `server/.env` or `server/serviceAccountKey.json` (do not zip them, do not send them in chat). If one was shared, create a new key / app password and delete the old one.
- Old files from the previous link-based version: delete `client/src/pages/ChangePassword.jsx` and `client/src/pages/ResetPassword.jsx` (they are no longer used).
