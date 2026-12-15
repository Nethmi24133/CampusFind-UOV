import { db } from '../firebase.js';
import { HttpError, nowIso } from '../utils/http.js';
import { byNewest, countOf, fromDoc } from './helpers.js';

const items = () => db.collection('items');
// Private verification text lives in its OWN collection. A normal item read can
// therefore never leak it; only the admin dashboard reads `itemSecrets`.
const secrets = () => db.collection('itemSecrets');
const claims = () => db.collection('claims');

/** Public shape of an item: no private details, no reporter identity. */
export function serializeItem(item) {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    category: item.category,
    color: item.color || '',
    location: item.location,
    itemDate: item.itemDate,
    publicDescription: item.publicDescription,
    imageUrl: item.imageFilename ? `/uploads/${item.imageFilename}` : null,
    status: item.status,
    createdAt: item.createdAt,
  };
}

export async function createItem(data, privateVerification) {
  const ref = items().doc();
  const doc = { ...data, status: 'open', createdAt: nowIso() };

  const batch = db.batch();
  batch.create(ref, doc);
  if (privateVerification) {
    batch.create(secrets().doc(ref.id), { privateVerification, createdAt: doc.createdAt });
  }
  await batch.commit();
  return { id: ref.id, ...doc };
}

export async function getItem(id) {
  return fromDoc(await items().doc(id).get());
}

/** id -> private verification text (admin only). */
export async function getSecrets(ids) {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const snaps = await db.getAll(...unique.map((id) => secrets().doc(id)));
  return new Map(snaps.filter((s) => s.exists).map((s) => [s.id, s.data().privateVerification]));
}

/**
 * Browse / search. Equality filters run in Firestore (no composite index needed);
 * the text search and sorting run here, which is fine at campus scale.
 */
export async function listItems({ type, category, location, q }) {
  let query = items();
  if (type) query = query.where('type', '==', type);
  if (category) query = query.where('category', '==', category);
  if (location) query = query.where('location', '==', location);

  const snap = await query.get();
  let list = snap.docs.map(fromDoc);

  if (q) {
    const needle = q.toLowerCase();
    list = list.filter((i) =>
      [i.title, i.publicDescription, i.color].some((f) => (f || '').toLowerCase().includes(needle))
    );
  }

  list.sort(byNewest);
  // Returned items sink to the bottom, newest first within each group.
  return [...list.filter((i) => i.status !== 'returned'), ...list.filter((i) => i.status === 'returned')];
}

/** Latest active reports for the home page. */
export async function recentActiveItems(limit = 6) {
  // Single-field orderBy needs no manual index. Fetch a window, then drop returned items.
  const snap = await items().orderBy('createdAt', 'desc').limit(60).get();
  return snap.docs
    .map(fromDoc)
    .filter((i) => i.status !== 'returned')
    .slice(0, limit);
}

export async function latestItems(limit = 12) {
  const snap = await items().orderBy('createdAt', 'desc').limit(limit).get();
  return snap.docs.map(fromDoc);
}

export async function listItemsByUser(userId) {
  const snap = await items().where('userId', '==', userId).get();
  return snap.docs.map(fromDoc).sort(byNewest);
}

/** Deletes an item, its private details and all its claims. Returns the removed item. */
export async function deleteItemCascade(itemId) {
  const item = await getItem(itemId);
  if (!item) return null;

  const claimSnap = await claims().where('itemId', '==', itemId).get();
  const batch = db.batch();
  claimSnap.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(secrets().doc(itemId));
  batch.delete(items().doc(itemId));
  await batch.commit();
  return item;
}

/** Admin: authorized -> returned. */
export async function markReturned(itemId) {
  await db.runTransaction(async (tx) => {
    const ref = items().doc(itemId);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpError(404, 'Item not found');
    if (snap.data().status !== 'return_authorized') {
      throw new HttpError(409, 'This item is not yet authorized for return.');
    }
    tx.update(ref, { status: 'returned' });
  });
}

export async function adminStats() {
  const base = items();
  const [lostAll, lostReturned, foundAll, foundReturned, pending] = await Promise.all([
    countOf(base.where('type', '==', 'lost')),
    countOf(base.where('type', '==', 'lost').where('status', '==', 'returned')),
    countOf(base.where('type', '==', 'found')),
    countOf(base.where('type', '==', 'found').where('status', '==', 'returned')),
    countOf(claims().where('status', '==', 'pending')),
  ]);
  return {
    lost: lostAll - lostReturned,
    found: foundAll - foundReturned,
    claims: pending,
    returned: lostReturned + foundReturned,
  };
}
