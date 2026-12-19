import { Router } from 'express';
import { listItemsByUser, serializeItem } from '../data/items.js';
import { listClaimsByUser, replyToClaim } from '../data/claims.js';
import { findMatches, strengthOf } from '../data/matches.js';
import { notifyAdmins, safely } from '../data/notifications.js';
import { getMany } from '../data/helpers.js';
import { requireStudent } from '../middleware/auth.js';
import { HttpError, asyncHandler, assertClaimId, assertMax } from '../utils/http.js';

const router = Router();

// GET /api/me/dashboard  -> the student's own reports, claims and possible matches
router.get(
  '/dashboard',
  requireStudent,
  asyncHandler(async (req, res) => {
    const [items, claims] = await Promise.all([listItemsByUser(req.user.id), listClaimsByUser(req.user.id)]);
    const claimedItems = await getMany('items', claims.map((c) => c.itemId));

    // Possible matches for my still-open LOST reports (public details of found items only).
    const openLost = items.filter((i) => i.type === 'lost' && i.status === 'open').slice(0, 5);
    const matchLists = await Promise.all(openLost.map((i) => findMatches(i, { limit: 3 })));
    const matches = {};
    openLost.forEach((lost, index) => {
      if (matchLists[index].length) {
        matches[lost.id] = matchLists[index].map((m) => ({
          ...serializeItem(m.item),
          strength: strengthOf(m.score),
        }));
      }
    });

    res.json({
      items: items.map(serializeItem),
      matches,
      claims: claims
        .filter((c) => claimedItems.has(c.itemId)) // skip claims whose item was removed
        .map((c) => {
          const item = claimedItems.get(c.itemId);
          return {
            id: c.id,
            itemId: item.id,
            itemTitle: item.title,
            imageUrl: item.imageFilename ? `/uploads/${item.imageFilename}` : null,
            location: item.location,
            itemDate: item.itemDate,
            verificationQuestion: item.verificationQuestion || '',
            verificationAnswer: c.verificationAnswer,
            status: c.status,
            // while the admin waits for more details, the admin note IS the question
            adminNote: c.adminNote || '',
            events: c.events || [],
            // the code is shown to the claimant only, and only until the handover is done
            handoverCode: c.status === 'approved' && item.status === 'return_authorized' ? c.handoverCode || '' : '',
            createdAt: c.createdAt,
          };
        }),
    });
  })
);

// POST /api/me/claims/:id/reply  body: { message }  -> answer the administrator's request for details
router.post(
  '/claims/:id/reply',
  requireStudent,
  asyncHandler(async (req, res) => {
    assertClaimId(req.params.id);
    const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
    if (!message) throw new HttpError(400, 'Please write your reply.');
    assertMax(message, 1500, 'Reply');

    const result = await replyToClaim({ claimIdValue: req.params.id, userId: req.user.id, message });

    await safely(
      notifyAdmins({
        type: 'claim_reply',
        title: 'Claimant replied',
        message: `The claimant for “${result.itemTitle}” sent the extra details you asked for.`,
        link: '/admin',
      })
    );

    res.json({ message: 'Reply sent. The administrator will review your claim again.' });
  })
);

export default router;
