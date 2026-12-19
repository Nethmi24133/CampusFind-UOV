import { db } from '../firebase.js';
import { HttpError, nowIso } from '../utils/http.js';
import { countOf, fromDoc, byNewest } from './helpers.js';
import { listAdminIds } from './users.js';

const notifications = () => db.collection('notifications');

const publicShape = (n) => ({
  id: n.id,
  type: n.type,
  title: n.title,
  message: n.message,
  link: n.link || '',
  read: !!n.read,
  createdAt: n.createdAt,
});

/** Notify several users at once (one batch, duplicates removed). */
export async function notifyMany(userIds, { type, title, message, link = '' }) {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (!unique.length) return;
  const batch = db.batch();
  const createdAt = nowIso();
  unique.forEach((userId) => {
    batch.create(notifications().doc(), { userId, type, title, message, link, read: false, createdAt });
  });
  await batch.commit();
}

export const notify = (userId, payload) => notifyMany([userId], payload);

export async function notifyAdmins(payload) {
  await notifyMany(await listAdminIds(), payload);
}

/**
 * Notifications are a convenience: a failure here must never make the real action
 * (submit a claim, approve a claim ...) fail. Log it and carry on.
 */
export async function safely(promise) {
  try {
    await promise;
  } catch (err) {
    console.error('[notifications] could not send:', err?.message || err);
  }
}

export async function listNotifications(userId, limit = 50) {
  const snap = await notifications().where('userId', '==', userId).get();
  return snap.docs.map(fromDoc).sort(byNewest).slice(0, limit).map(publicShape);
}

export async function unreadCount(userId) {
  return countOf(notifications().where('userId', '==', userId).where('read', '==', false));
}

export async function markRead(userId, id) {
  const ref = notifications().doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data().userId !== userId) throw new HttpError(404, 'Notification not found');
  await ref.update({ read: true });
}

export async function markAllRead(userId) {
  const snap = await notifications().where('userId', '==', userId).where('read', '==', false).get();
  if (snap.empty) return 0;
  const batch = db.batch();
  snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
  await batch.commit();
  return snap.size;
}
