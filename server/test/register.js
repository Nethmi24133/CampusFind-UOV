// Fake SMTP settings so "e-mail is configured" in tests (the nodemailer shim catches every message).
process.env.SMTP_HOST = 'smtp.test';
process.env.SMTP_USER = 'campusfind@test';
process.env.SMTP_PASS = 'secret';
process.env.SMTP_FROM = 'CampusFind <campusfind@test>';
globalThis.__mailbox = []; // the nodemailer shim pushes every sent message here

import { register } from 'node:module';
register('./loader.js', import.meta.url);
