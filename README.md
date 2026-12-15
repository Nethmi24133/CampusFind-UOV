<<<<<<< HEAD
# CampusFind — Student Lost & Found System
### React + Express + Node.js + **Firebase Firestore**

Full-stack version of CampusFind for the **University of Vavuniya**. It keeps the MERN structure (React frontend, Express/Node backend) and replaces MongoDB with **Firebase Firestore** as the database. Optional **Firebase Storage** holds item photos.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 (Vite) + React Router |
| Backend | Node.js + Express (REST API) |
| Database | **Firebase Firestore** via the Firebase Admin SDK |
| Photos | Local `server/uploads/` **or** Firebase Storage |
| Auth | Express login: bcrypt + JWT in an httpOnly cookie |

> **Why the browser never talks to Firebase directly:** all reads/writes go through the Express API, which enforces who may see what (for example, the finder's private verification details are admin-only). `firestore.rules` denies every direct client access.

## Folder Structure

```text
CampusFind_Firebase/
├── package.json            # root scripts
├── firebase.json           # Firestore emulator + rules config
├── firestore.rules         # deny-all (server uses the Admin SDK)
├── firestore.indexes.json  # no custom indexes required
├── server/
│   ├── .env.example
│   ├── uploads/            # photos when not using Firebase Storage
│   └── src/
│       ├── server.js, app.js, config.js, seedAdmin.js
│       ├── firebase.js     # Firebase Admin init (key file / env / emulator)
│       ├── data/           # users.js, items.js, claims.js, helpers.js  (all Firestore code)
│       ├── middleware/     # auth.js, upload.js, errors.js
│       ├── routes/         # auth.js, items.js, me.js, admin.js
│       └── utils/          # http.js, storage.js
└── client/                 # React app (pages, components, context, api)
```

## Firestore Data Model

| Collection | Document id | Fields |
|---|---|---|
| `users` | auto | name, email, studentId, passwordHash, role (`student`/`admin`), createdAt |
| `items` | auto | userId, type, title, category, color, location, itemDate, publicDescription, imageFilename, status, createdAt |
| `itemSecrets` | = item id | **privateVerification**, createdAt  (admin-only) |
| `claims` | `itemId_userId` | itemId, userId, verificationAnswer, status, adminNote, createdAt |

- The claim id `itemId_userId` guarantees **one claim per student per item**.
- Private details are in their own collection, so a normal item read cannot leak them.
- Approving/rejecting a claim and submitting one run in **Firestore transactions**, so two claimants can never both be approved.

## Setup

### 1. Requirements
- **Node.js 18+**
- A free **Firebase** account (https://console.firebase.google.com) — or use the local emulator (step 3, Option C)

### 2. Create the Firebase project (Option A — cloud, recommended)
1. Firebase Console → **Add project** (Analytics not needed).
2. **Build → Firestore Database → Create database** (choose a region; *production mode* is fine, the rules are deny-all).
3. **Project settings (⚙) → Service accounts → Generate new private key** → save the file as  
   `server/serviceAccountKey.json`  
   *(never commit or share this file; `.gitignore` already excludes it)*

### 3. Configure & run
```bash
cd CampusFind_Firebase
npm run install:all

# Windows: copy server\.env.example server\.env      Mac/Linux: cp server/.env.example server/.env
# Edit server/.env : set JWT_SECRET, keep FIREBASE_SERVICE_ACCOUNT_PATH=./serviceAccountKey.json

npm run dev
```
Open **http://localhost:5173**

**Option B – no key file:** fill `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` in `.env` (useful for hosting dashboards).

**Option C – local emulator (no Firebase account, data is temporary):** needs Java 11+.
```bash
npm run emulator                      # terminal 1  (Firestore on :8080, UI on :4000)
# in server/.env set:  FIRESTORE_EMULATOR_HOST=127.0.0.1:8080   and   FIREBASE_PROJECT_ID=campusfind-local
npm run dev                           # terminal 2
```

### Demo admin account (created automatically on first start)
```text
Email:    admin@campusfind.local
Password: Admin123!
```
Change `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `server/.env` **before the first run** for real use.

## Photos: local disk or Firebase Storage
- Default: saved in `server/uploads/` (served at `/uploads/<file>`).
- To use Firebase Storage: enable Storage in the console, then set `FIREBASE_STORAGE_BUCKET=your-project-id.firebasestorage.app` in `.env`. Photos stay private in the bucket and are streamed through the same `/uploads/<file>` URL, so the frontend needs no change. (Firebase may require the pay-as-you-go *Blaze* plan to create a Storage bucket — check your console. Use local disk if you stay on the free plan.)
- Hosts with a temporary disk (e.g. free Render/Railway tiers) lose local photos on restart — use Storage there.

## Production (single server)
```bash
npm run build          # builds client/dist
# server/.env: NODE_ENV=production, strong JWT_SECRET, Firebase credentials
npm start              # Express serves the API and the React build on :5000
```
Over plain `http://localhost` also set `COOKIE_SECURE=false`.

## Claim Procedure
```text
Student reports a lost / found item  →  everyone browses photo + basic details
→ possible owner claims a FOUND item with private proof
→ admin compares it with the finder's hidden details → Approve / Reject
→ physical handover → admin marks Returned
```
Status flow: `open → claim_pending → return_authorized → returned`

## REST API
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` · `/login` · `/logout` | public | Account & session |
| GET | `/api/auth/me` · `/api/meta` | public | Current user · categories & locations |
| GET | `/api/items?type&category&location&q` | public | Browse / search |
| GET | `/api/items/recent` · `/api/items/:id` | public | Home list · public details |
| POST | `/api/items` | student | Create report (multipart, optional `image`) |
| DELETE | `/api/items/:id` | owner | Delete own report |
| POST | `/api/items/:id/claim` | student | Submit ownership claim |
| GET | `/api/me/dashboard` | student | Own reports and claims |
| GET | `/api/admin/dashboard` | admin | Stats, pending claims, handovers, recent |
| PATCH | `/api/admin/claims/:id` | admin | `{ action: "approved"｜"rejected", adminNote }` |
| PATCH | `/api/admin/items/:id/mark-returned` | admin | Complete handover |
| DELETE | `/api/admin/items/:id` | admin | Remove any report |

## Notes on scale
Firestore has no regex/full-text search, so the browse page filters by type/category/location in Firestore and does the keyword search and sorting on the server. This avoids custom indexes and is fine for a campus-sized dataset (thousands of reports). For much larger data, add Algolia/Typesense for search.

---
CampusFind — Student Lost & Found System · University of Vavuniya · Designed & Developed by Nethmi
=======
# CampusFind-UOV
This website most helpfull for university student, lecturer and people who lost their items can easily find through this website.
>>>>>>> 83de43592a3fbfc59e1763848dcc09078989b950
