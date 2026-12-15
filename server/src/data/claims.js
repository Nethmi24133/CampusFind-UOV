import { db } from '../firebase.js';
import { HttpError, nowIso } from '../utils/http.js';
import { byOldest, byNewest, fromDoc } from './helpers.js';

const claims = () => db.collection('claims');
const items = () => db.collection('items');

// One claim per student per item: the document id is made from both ids, so a
// second attempt fails with ALREADY_EXISTS (no race conditions, no duplicate check query).
const claimId = (itemId, userId) => `${itemId}_${userId}`;

export async function hasClaimed(itemId, userId) {
  return (await claims().doc(claimId(itemId, userId)).get()).exists;
}

/** Student submits an ownership claim for a FOUND item. */
export async function createClaim({ itemId, userId, verificationAnswer }) {
  const itemRef = items().doc(itemId);
  const claimRef = claims().doc(claimId(itemId, userId));

  try {
    await db.runTransaction(async (tx) => {
      const itemSnap = await tx.get(itemRef);
      if (!itemSnap.exists) throw new HttpError(404, 'Item not found');
      const item = itemSnap.data();

      if (item.type !== 'found') throw new HttpError(400, 'Claims can only be submitted for found-item reports.');
      if (!['open', 'claim_pending'].includes(item.status)) {
        throw new HttpError(409, 'This item is no longer accepting new claims.');
      }
      if (item.userId === userId) throw new HttpError(400, 'You cannot claim an item you reported yourself.');

      tx.create(claimRef, {
        itemId,
        userId,
        verificationAnswer,
        status: 'pending',
        adminNote: '',
        createdAt: nowIso(),
      });
      tx.update(itemRef, { status: 'claim_pending' });
    });
  } catch (err) {
    if (err?.code === 6) throw new HttpError(409, 'You already submitted a claim for this item.'); // ALREADY_EXISTS
    throw err;
  }
}

export async function listClaimsByUser(userId) {
  const snap = await claims().where('userId', '==', userId).get();
  return snap.docs.map(fromDoc).sort(byNewest);
}

export async function listClaimsByStatus(status) {
  const snap = await claims().where('status', '==', status).get();
  return snap.docs.map(fromDoc).sort(byOldest);
}

/**
 * Admin decision. Everything happens in one transaction so two admins (or two
 * clicks) can never approve two different claimants for the same item.
 */
export async function decideClaim({ claimIdValue, action, adminNote }) {
  const claimRef = claims().doc(claimIdValue);

  return db.runTransaction(async (tx) => {
    // ---- all reads first ----
    const claimSnap = await tx.get(claimRef);
    if (!claimSnap.exists) throw new HttpError(404, 'Claim not found');
    const claim = claimSnap.data();
    if (claim.status !== 'pending') throw new HttpError(409, 'This claim has already been reviewed.');

    const itemRef = items().doc(claim.itemId);
    const [itemSnap, pendingSnap] = await Promise.all([
      tx.get(itemRef),
      tx.get(claims().where('itemId', '==', claim.itemId).where('status', '==', 'pending')),
    ]);
    const others = pendingSnap.docs.filter((d) => d.id !== claimSnap.id);

    // ---- then writes ----
    tx.update(claimRef, { status: action, adminNote });

    if (action === 'approved') {
      if (itemSnap.exists) tx.update(itemRef, { status: 'return_authorized' });
      // Only one person can receive the item: reject every other pending claim.
      others.forEach((d) => tx.update(d.ref, { status: 'rejected', adminNote: 'Another claim was approved.' }));
    } else if (others.length === 0 && itemSnap.exists && itemSnap.data().status === 'claim_pending') {
      tx.update(itemRef, { status: 'open' }); // no claims left to review
    }
    return action;
  });
}
