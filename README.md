# CampusFind UOV — University Lost & Found Management System

CampusFind is a full-stack web application for reporting, browsing and recovering lost and found items within the University of Vavuniya.

## Project focus: *verified return*, not just a notice board

Many campus lost-and-found tools only list items. CampusFind UOV concentrates on **what happens after someone says "that is mine"** — making the return safe, traceable and fast:

| Focus area | What CampusFind does |
|---|---|
| **Claim verification workflow** | The finder writes a *verification question* (public) and the *correct answer* (admin-only). Claimants answer the question; the administrator sees both answers side by side with an advisory **match hint**, can **ask for more details** (claimant replies in the app), then approves or rejects. Every step is recorded in a **claim timeline**. |
| **Secure handover** | Approval creates a one-time **6-digit handover code** that only the claimant sees. The administrator must type it to mark the item *Returned*, so the item can only be given to the approved person. |
| **Notifications** | In-app notification centre with unread badge: new claim (admin), details requested / approved / rejected / returned (claimant), owner verified (finder). |
| **Smart match suggestions** | When a *found* item is reported, owners of similar *lost* reports are notified, and a student's dashboard lists possible matches (same category, place, date, wording) — public details only. |

Private details are stored in a separate Firestore collection (`itemSecrets`), the handover code is never sent to the administrator's browser, and Firestore rules deny all direct client access.

## Technology stack

- Frontend: React 18, React Router, Vite, JavaScript
- Backend: Node.js and Express REST API
- Database: Firebase Firestore (Firebase Admin SDK)
- Authentication: bcrypt password hashing and JWT in an HTTP-only cookie; forgotten passwords are reset with a 6-digit code sent by e-mail (Nodemailer / SMTP) — see [`PASSWORD_RESET_SETUP.md`](PASSWORD_RESET_SETUP.md)
- Image storage: Firestore (`itemPhotos`) by default, or Firebase Storage when configured. The browser shrinks photos before upload

The browser communicates with the Express API. Firestore rules deny direct client access; the server uses the Firebase Admin SDK.

## Main features

- Student registration and login
- Lost/found item reports with optional photos
- Browse, search and filter item reports
- Student dashboard for personal reports and claims
- Ownership claims for found items
- Private verification details separated from public item data
- Admin review and approval/rejection of claims
- Admin handover completion and returned-item status
- Claim verification with a finder-defined question, admin match hint, "ask for more details" loop and claim timeline
- One-time 6-digit handover code required to mark an item as returned
- In-app notifications with an unread badge
- Smart lost ↔ found match suggestions

## Requirements

- Node.js 18 or later
- A Firebase project with Firestore enabled, or the Firebase emulator for local development

## Setup

1. Create a Firebase project and enable Firestore.
2. Create a service-account key in Firebase Project settings → Service accounts. Save it locally as `server/serviceAccountKey.json`. **Never commit or share this file.**
3. Copy `server/.env.example` to `server/.env` and configure the values.
4. Install dependencies and run the app:

```bash
npm run install:all
npm run dev
```

Open `http://localhost:5173`.

For Windows PowerShell, copy the environment template with:

```powershell
Copy-Item server/.env.example server/.env
```

For Windows Command Prompt:

```cmd
copy server\.env.example server\.env
```

## Environment variables

See `server/.env.example`. Set a long, random `JWT_SECRET` and a unique administrator email/password before running the app. Do not use the example development credentials in a deployed environment.

To use Firebase Storage, enable it in Firebase and set `FIREBASE_STORAGE_BUCKET`. Without that setting, photos are saved in the Firestore collection `itemPhotos`, so no hosting disk is needed.

## Build and production

```bash
npm run build
npm start
```

Set `NODE_ENV=production`, `JWT_SECRET`, Firebase credentials, `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` in the deployment environment. Use HTTPS in production.

### Deploying to Vercel

`vercel.json` serves the built React app and sends `/api/*` and `/uploads/*` to the Express app through `api/index.mjs`. Import the repository in Vercel and add `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` as environment variables. Do not set `FIREBASE_SERVICE_ACCOUNT_PATH` there.

`ADMIN_PASSWORD` is only used when the administrator account is first created. To change it later, edit it in `server/.env` and run `npm run reset:admin --prefix server`.

## Claim workflow

```text
Finder reports a FOUND item + verification question + private answer
        │                                   (smart matching notifies owners of similar lost reports)
        ▼
Possible owner answers the question  ──▶  claim = pending        (admin + finder notified)
        │
        ▼
Administrator compares the answers (match hint, claim timeline)
   ├── Ask for more details ──▶ needs_info ──▶ claimant replies ──▶ pending again
   ├── Reject  ──▶ claimant notified (item re-opens if no other claim is active)
   └── Approve ──▶ item = return_authorized, other claims auto-rejected,
                   claimant gets a 6-digit handover code
        │
        ▼
Handover in person: administrator types the code ──▶ item = returned
                                                      (claimant + finder notified)
```

Claim statuses: `pending → needs_info ⇄ pending → approved | rejected`.
Item statuses: `open → claim_pending → return_authorized → returned`.

## Firestore data (collections)

| Collection | Document id | Main fields |
|---|---|---|
| `users` | auto | name, email, studentId, passwordHash, role |
| `items` | auto | userId, type, title, category, color, location, itemDate, publicDescription, **verificationQuestion** (found), status |
| `itemSecrets` | = item id | privateVerification (admin-only) |
| `itemPhotos` | = photo file name | data (image bytes), createdAt |
| `claims` | `itemId_userId` | verificationAnswer, status, adminNote, **events[]** (timeline), **handoverCode** (claimant only) |
| `notifications` | auto | userId, type, title, message, link, read, createdAt |

No composite indexes are needed (only single-field and equality queries).

## Automated tests

```bash
cd server
npm test
```

The tests run the real data layer **and the real route handlers** against an in-memory Firestore, so they need no Firebase account, key file or internet. They cover the whole verification workflow (claim → more details → approve → handover code → returned), privacy (private answers / handover code never leak), role checks, notifications and match suggestions.
Run `npm test` after every change to the server.

## Testing with real campus items

See [`TESTING.md`](TESTING.md) for the test plan, consent rules and a results table you can reuse in your report.

## Important security notes

- Never commit `.env`, Firebase service-account JSON files, private keys, passwords or real user data.
- Keep Firestore rules deployed as deny-all when all access is intended to go through the Express API.
- Use strong production secrets and restrict access to the administrator account.
- Test the application with consented sample items before using real campus data.

## Project structure

```text
CampusFind_UOV/
├── client/                 # React + Vite frontend
├── server/                 # Express API and Firebase Admin integration
│   ├── src/
│   │   ├── data/           # Firestore data access
│   │   ├── middleware/     # Authentication, upload and error middleware
│   │   ├── routes/         # Auth, items, student and admin APIs
│   │   └── utils/          # Storage and HTTP helpers
│   ├── uploads/            # Older local photos (ignored by Git)
│   └── .env.example
├── firebase.json
├── firestore.rules
└── package.json
```

University of Vavuniya · CampusFind UOV
