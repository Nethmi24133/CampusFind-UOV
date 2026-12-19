import crypto from 'node:crypto';
import { db } from '../firebase.js';
import { HttpError, nowIso } from '../utils/http.js';
import { byOldest, byNewest, fromDoc } from './helpers.js';

const claims = () => db.collection('claims');
const items = () => db.collection('items');

/**
 * Claim life-cycle (the verification workflow):
 *
 *   pending ──▶ approved ──▶ (item handed over, item = returned)
 *      │  ▲
 *      │  └── claimant replies ──┐
 *      ├──▶ needs_info ──────────┘   (administrator asks for more details)
 *      └──▶ rejected
 *
 * Every step is appended to `events`, so claimant and administrator see the same timeline.
 */
export const ACTIVE_CLAIM_STATUSES = ['pending', 'needs_info'];

const makeEvent = (type, note = '') => ({ type, at: nowIso(), ...(note ? { note } : {}) });

// One claim per student per item: the document id is made from both ids.
const claimId = (itemId, userId) => `${itemId}_${userId}`;

export async function hasClaimed(itemId, userId) {
  return (await claims().doc(claimId(itemId, userId)).get()).exists;
}

/** Student submits an ownership claim for a FOUND item. */
export async function createClaim({ itemId, userId, verificationAnswer }) {
  const itemRef = items().doc(itemId);
  const id = claimId(itemId, userId);
  const claimRef = claims().doc(id);

  try {
    return await db.runTransaction(async (tx) => {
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
        events: [makeEvent('submitted')],
        createdAt: nowIso(),
      });
      tx.update(itemRef, { status: 'claim_pending' });

      return { id, itemTitle: item.title, finderId: item.userId };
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

/** Claims the administrator still has to act on (new ones + the ones waiting for the claimant). */
export async function listActiveClaims() {
  const lists = await Promise.all(ACTIVE_CLAIM_STATUSES.map(listClaimsByStatus));
  return lists.flat().sort(byOldest);
}

/**
 * Administrator decision: 'approved' | 'rejected' | 'needs_info'.
 * One transaction, so two clicks (or two admins) can never approve two different claimants.
 * Returns what the route needs to send notifications.
 */
export async function decideClaim({ claimIdValue, action, adminNote }) {
  if (!['approved', 'rejected', 'needs_info'].includes(action)) throw new HttpError(400, 'Invalid action');
  if (action === 'needs_info' && !adminNote) {
    throw new HttpError(400, 'Please write what extra information the claimant should provide.');
  }

  const claimRef = claims().doc(claimIdValue);

  return db.runTransaction(async (tx) => {
    // ---- all reads first ----
    const claimSnap = await tx.get(claimRef);
    if (!claimSnap.exists) throw new HttpError(404, 'Claim not found');
    const claim = claimSnap.data();
    if (!ACTIVE_CLAIM_STATUSES.includes(claim.status)) {
      throw new HttpError(409, 'This claim has already been reviewed.');
    }

    const itemRef = items().doc(claim.itemId);
    const [itemSnap, siblingSnap] = await Promise.all([
      tx.get(itemRef),
      tx.get(claims().where('itemId', '==', claim.itemId)),
    ]);
    const item = itemSnap.exists ? itemSnap.data() : null;
    const others = siblingSnap.docs.filter(
      (d) => d.id !== claimSnap.id && ACTIVE_CLAIM_STATUSES.includes(d.data().status)
    );

    const base = {
      action,
      claimId: claimSnap.id,
      claimantId: claim.userId,
      itemTitle: item?.title || 'your item',
      finderId: item?.userId || null,
      adminNote,
    };
    const eventType = action === 'needs_info' ? 'info_requested' : action;
    const events = [...(claim.events || []), makeEvent(eventType, adminNote)];

    // ---- then writes ----
    if (action === 'approved') {
      if (!item || !['open', 'claim_pending'].includes(item.status)) {
        throw new HttpError(409, 'This item is no longer open for approval.');
      }
      // 6-digit code: only the claimant sees it; the admin must type it at handover.
      const handoverCode = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

      tx.update(claimRef, { status: 'approved', adminNote, events, handoverCode });
      tx.update(itemRef, { status: 'return_authorized' });

      const rejectedOthers = [];
      others.forEach((d) => {
        const data = d.data();
        const note = 'Another claim was approved.';
        tx.update(d.ref, {
          status: 'rejected',
          adminNote: note,
          events: [...(data.events || []), makeEvent('rejected', note)],
        });
        rejectedOthers.push({ claimId: d.id, claimantId: data.userId });
      });
      return { ...base, rejectedOthers };
    }

    if (action === 'needs_info') {
      tx.update(claimRef, { status: 'needs_info', adminNote, events });
      return { ...base, rejectedOthers: [] };
    }

    // rejected
    tx.update(claimRef, { status: 'rejected', adminNote, events });
    if (others.length === 0 && item && item.status === 'claim_pending') {
      tx.update(itemRef, { status: 'open' }); // nothing left to review: item is open again
    }
    return { ...base, rejectedOthers: [] };
  });
}

/** Claimant answers the administrator's request for more details. */
export async function replyToClaim({ claimIdValue, userId, message }) {
  const claimRef = claims().doc(claimIdValue);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(claimRef);
    if (!snap.exists || snap.data().userId !== userId) throw new HttpError(404, 'Claim not found');
    const claim = snap.data();
    if (claim.status !== 'needs_info') {
      throw new HttpError(409, 'The administrator is not waiting for more details on this claim.');
    }
    const itemSnap = await tx.get(items().doc(claim.itemId));

    tx.update(claimRef, {
      status: 'pending',
      events: [...(claim.events || []), makeEvent('info_provided', message)],
    });
    return { claimId: snap.id, itemTitle: itemSnap.exists ? itemSnap.data().title : 'an item' };
  });
}

const sameCode = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/**
 * Administrator hands the item over: approved -> returned.
 * The administrator must type the 6-digit code the claimant sees on their dashboard,
 * so the item can only be given to the person who was actually approved.
 */
export async function completeHandover({ itemId, code }) {
  return db.runTransaction(async (tx) => {
    const itemRef = items().doc(itemId);
    const [itemSnap, claimSnap] = await Promise.all([
      tx.get(itemRef),
      tx.get(claims().where('itemId', '==', itemId)),
    ]);
    if (!itemSnap.exists) throw new HttpError(404, 'Item not found');
    const item = itemSnap.data();
    if (item.status !== 'return_authorized') {
      throw new HttpError(409, 'This item is not yet authorized for return.');
    }

    const approved = claimSnap.docs.find((d) => d.data().status === 'approved');
    const expected = approved?.data().handoverCode;
    if (expected && !sameCode(String(code || '').trim(), expected)) {
      throw new HttpError(403, 'Incorrect handover code. Ask the claimant to show the code on their dashboard.');
    }

    tx.update(itemRef, { status: 'returned', returnedAt: nowIso() });
    if (approved) {
      tx.update(approved.ref, { events: [...(approved.data().events || []), makeEvent('returned')] });
    }
    return {
      itemTitle: item.title,
      finderId: item.userId,
      claimantId: approved ? approved.data().userId : null,
    };
  });
}
