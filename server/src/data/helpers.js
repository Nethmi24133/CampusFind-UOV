import { db } from '../firebase.js';

/** Turns a Firestore document snapshot into a plain object with an `id`. */
export const fromDoc = (snap) => (snap.exists ? { id: snap.id, ...snap.data() } : null);

/** Runs a Firestore count() aggregation. */
export async function countOf(query) {
  const snap = await query.count().get();
  return snap.data().count;
}

/**
 * Fetches many documents by id in one round trip.
 * Returns a Map(id -> object) containing only the documents that exist.
 */
export async function getMany(collectionName, ids) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return new Map();
  const refs = unique.map((id) => db.collection(collectionName).doc(id));
  const snaps = await db.getAll(...refs);
  return new Map(snaps.filter((s) => s.exists).map((s) => [s.id, { id: s.id, ...s.data() }]));
}

/** Newest first (createdAt is an ISO string, so string comparison is correct). */
export const byNewest = (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);
export const byOldest = (a, b) => -byNewest(a, b);
