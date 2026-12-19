import { Router } from 'express';
import {
  adminStats,
  deleteItemCascade,
  getItem,
  getSecrets,
  latestItems,
  serializeItem,
} from '../data/items.js';
import { completeHandover, decideClaim, listActiveClaims, listClaimsByStatus } from '../data/claims.js';
import { notify, notifyMany, safely } from '../data/notifications.js';
import { matchHint } from '../utils/matching.js';
import { getMany } from '../data/helpers.js';
import { requireAdmin } from '../middleware/auth.js';
import { removeImage } from '../utils/storage.js';
import { HttpError, asyncHandler, assertId, assertClaimId, assertMax } from '../utils/http.js';

const router = Router();
router.use(requireAdmin); // every route below is administrator-only

const imageUrl = (item) => (item.imageFilename ? `/uploads/${item.imageFilename}` : null);

// GET /api/admin/dashboard
router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const [stats, pending, approved, recent] = await Promise.all([
      adminStats(),
      listActiveClaims(), // new claims + claims waiting for the claimant's reply
      listClaimsByStatus('approved'),
      latestItems(12),
    ]);

    const itemMap = await getMany('items', [...pending, ...approved].map((c) => c.itemId));
    const userMap = await getMany('users', [
      ...pending.map((c) => c.userId),
      ...approved.map((c) => c.userId),
      ...[...itemMap.values()].map((i) => i.userId),
      ...recent.map((i) => i.userId),
    ]);
    // The ONLY place private verification details are ever read.
    const secretMap = await getSecrets(pending.map((c) => c.itemId));

    res.json({
      stats,
      pendingClaims: pending
        .filter((c) => itemMap.has(c.itemId) && userMap.has(c.userId))
        .map((c) => {
          const item = itemMap.get(c.itemId);
          const claimant = userMap.get(c.userId);
          return {
            id: c.id,
            itemId: item.id,
            title: item.title,
            category: item.category,
            color: item.color || '',
            location: item.location,
            itemDate: item.itemDate,
            publicDescription: item.publicDescription,
            privateVerification: secretMap.get(item.id) || '',
            verificationQuestion: item.verificationQuestion || '',
            // advisory only: how many key words of the private details the claimant also mentioned
            hint: matchHint(secretMap.get(item.id), c.verificationAnswer),
            status: c.status,
            events: c.events || [],
            imageUrl: imageUrl(item),
            reporterName: userMap.get(item.userId)?.name || 'Unknown',
            claimantName: claimant.name,
            claimantStudentId: claimant.studentId || '',
            claimantEmail: claimant.email,
            verificationAnswer: c.verificationAnswer,
            createdAt: c.createdAt,
          };
        }),
      approvedClaims: approved
        .filter((c) => itemMap.has(c.itemId) && userMap.has(c.userId))
        .filter((c) => itemMap.get(c.itemId).status === 'return_authorized')
        .map((c) => {
          const item = itemMap.get(c.itemId);
          const claimant = userMap.get(c.userId);
          return {
            id: c.id,
            itemId: item.id,
            title: item.title,
            location: item.location,
            itemDate: item.itemDate,
            imageUrl: imageUrl(item),
            claimantName: claimant.name,
            claimantStudentId: claimant.studentId || '',
          };
        }),
      recentItems: recent.map((i) => ({
        ...serializeItem(i),
        reporterName: userMap.get(i.userId)?.name || 'Unknown',
      })),
    });
  })
);

// PATCH /api/admin/claims/:id   body: { action: 'approved' | 'rejected' | 'needs_info', adminNote }
router.patch(
  '/claims/:id',
  asyncHandler(async (req, res) => {
    assertClaimId(req.params.id);
    const { action } = req.body;
    if (!['approved', 'rejected', 'needs_info'].includes(action)) throw new HttpError(400, 'Invalid action');
    const adminNote = typeof req.body.adminNote === 'string' ? req.body.adminNote.trim() : '';
    assertMax(adminNote, 500, 'Admin note');

    const result = await decideClaim({ claimIdValue: req.params.id, action, adminNote });

    // Tell the people involved (best effort - never fails the decision itself).
    const title = result.itemTitle;
    const notes = adminNote ? ` Note: ${adminNote}` : '';
    const tasks = [];
    if (action === 'approved') {
      tasks.push(
        notify(result.claimantId, {
          type: 'claim_approved',
          title: 'Your claim was approved',
          message: `Your claim for “${title}” was approved. Open your dashboard to see your handover code, then meet the administrator.${notes}`,
          link: '/dashboard',
        }),
        notify(result.finderId, {
          type: 'claim_approved_finder',
          title: 'Owner verified',
          message: `The owner of your found item “${title}” was verified. Thank you for helping!`,
          link: '/dashboard',
        }),
        notifyMany(result.rejectedOthers.map((r) => r.claimantId), {
          type: 'claim_rejected',
          title: 'Your claim was not approved',
          message: `Another claim for “${title}” was approved.`,
          link: '/dashboard',
        })
      );
    } else if (action === 'rejected') {
      tasks.push(
        notify(result.claimantId, {
          type: 'claim_rejected',
          title: 'Your claim was not approved',
          message: `Your claim for “${title}” could not be verified.${notes}`,
          link: '/dashboard',
        })
      );
    } else {
      tasks.push(
        notify(result.claimantId, {
          type: 'info_requested',
          title: 'More details needed',
          message: `The administrator needs more information about your claim for “${title}”: ${adminNote}`,
          link: '/dashboard',
        })
      );
    }
    await safely(Promise.all(tasks));

    const messages = {
      approved: 'Claim approved. The claimant now has a handover code - ask for it when handing the item over.',
      rejected: 'Claim rejected.',
      needs_info: 'Request sent. The claimant has been notified and can reply from their dashboard.',
    };
    res.json({ message: messages[action] });
  })
);

// PATCH /api/admin/items/:id/mark-returned   body: { code }  (the claimant's 6-digit handover code)
router.patch(
  '/items/:id/mark-returned',
  asyncHandler(async (req, res) => {
    assertId(req.params.id);
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';

    const result = await completeHandover({ itemId: req.params.id, code });

    await safely(
      Promise.all([
        notify(result.claimantId, {
          type: 'item_returned',
          title: 'Item returned',
          message: `“${result.itemTitle}” was handed over to you. Case closed.`,
          link: '/dashboard',
        }),
        notify(result.finderId, {
          type: 'item_returned_finder',
          title: 'Your found item is back with its owner',
          message: `“${result.itemTitle}” was returned to its owner. Thank you!`,
          link: '/dashboard',
        }),
      ])
    );

    res.json({ message: 'Handover confirmed. The item is marked as Returned.' });
  })
);

// DELETE /api/admin/items/:id
router.delete(
  '/items/:id',
  asyncHandler(async (req, res) => {
    assertId(req.params.id);
    if (!(await getItem(req.params.id))) throw new HttpError(404, 'Item not found');
    const item = await deleteItemCascade(req.params.id);
    await removeImage(item?.imageFilename);
    res.json({ message: 'Report removed by administrator.' });
  })
);

export default router;
