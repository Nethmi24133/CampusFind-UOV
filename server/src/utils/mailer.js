import { config } from '../config.js';

/** True when SMTP settings are present in server/.env. */
export const mailConfigured = () => !!(config.smtp.host && config.smtp.user && config.smtp.pass);

let transporter = null;

async function getTransporter() {
  if (!transporter) {
    // Loaded only when mail is really sent, so the app starts even before SMTP is set up.
    const { default: nodemailer } = await import('nodemailer');
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure, // true for port 465, false for 587 (STARTTLS)
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

export async function sendMail({ to, subject, text, html }) {
  const from = config.smtp.from || `CampusFind <${config.smtp.user}>`;
  await (await getTransporter()).sendMail({ from, to, subject, text, html });
}

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Subject + plain text + HTML for the "your reset code" e-mail (CampusFind maroon). */
export function passwordResetEmail({ name, code, minutes }) {
  const safeName = escapeHtml(name || 'there');
  return {
    subject: `Your CampusFind password reset code: ${code}`,
    text:
      `Hello ${name || 'there'},\n\n` +
      `Your CampusFind password reset code is: ${code}\n\n` +
      `It expires in ${minutes} minutes. If you did not ask to reset your password, ignore this e-mail - ` +
      `your password stays the same.\n\nCampusFind · University of Vavuniya`,
    html: `
<div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #e8dbe2;border-radius:16px;overflow:hidden">
  <div style="background:#72304f;color:#fff;padding:18px 24px;font-size:20px;font-weight:700">CampusFind</div>
  <div style="padding:24px;color:#2b1a24">
    <p>Hello ${safeName},</p>
    <p>Use this code to reset your CampusFind password:</p>
    <p style="font-size:34px;letter-spacing:10px;font-weight:700;color:#72304f;background:#f6e9f0;border-radius:12px;padding:14px;text-align:center;margin:18px 0">${code}</p>
    <p>The code expires in <strong>${minutes} minutes</strong>. If you did not ask for this, you can safely ignore this e-mail.</p>
    <p style="color:#7a6571;font-size:13px">CampusFind · University of Vavuniya</p>
  </div>
</div>`,
  };
}
