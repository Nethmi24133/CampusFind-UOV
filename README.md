# CampusFind UOV 🎓
### University of Vavuniya – Lost and Found Management System

CampusFind UOV is a web-based Lost and Found Management System designed to help students at the University of Vavuniya report, search, and recover lost belongings through a centralized online platform.

The system provides an organized way to publish lost and found item reports, submit ownership claims, and manage the item-return process.

## ✨ Key Features

- **User Authentication** – Student registration and login.
- **Lost Item Reporting** – Report belongings that have been lost.
- **Found Item Reporting** – Publish details of found belongings.
- **Browse & Search** – Search and filter lost and found reports.
- **Image Uploads** – Upload item photographs.
- **Ownership Claims** – Submit claims to recover found belongings.
- **Admin Dashboard** – Review claims and manage reports.
- **Claim Management** – Approve or reject ownership claims.
- **Item Return Management** – Track items that have been successfully returned.
- **Dashboard Statistics** – View lost, found and returned item statistics.

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Programming Language | JavaScript |
| Build Tool | Vite |
| Routing | React Router |
| Backend | Node.js & Express.js |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| Image Storage | Firebase Cloud Storage |
| Backend Security | Firebase Admin SDK |
| Version Control | Git & GitHub |

## 📁 Project Structure

```text
CampusFind-UOV/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── firebase.js
│   │   ├── api.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── firebaseAdmin.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
│
├── firestore.rules
├── storage.rules
├── firebase.json
├── .gitignore
└── README.md
```
## 🔐 Security Notes

- Never upload `.env` files to GitHub.
- Never publish Firebase Admin SDK private keys or service account credentials.
- Keep sensitive verification information separate from public item reports.
- Protected backend routes require Firebase authentication.
- Administrator operations require administrator authorization.
- Configure Firebase Firestore and Storage security rules before deployment.

## 🔗 Repository

GitHub: https://github.com/Nethmi24133/CampusFind-UOV

## 🎯 Project Purpose

CampusFind UOV aims to make the lost and found process at the University of Vavuniya more accessible, organized and efficient by providing a dedicated digital platform for the university community.

---

**Developed as an Individual Software Engineering Project for ICT Expo 5.0.**

