import { Router } from 'express';
import { listItemsByUser, serializeItem } from '../data/items.js';
import { listClaimsByUser } from '../data/claims.js';
import { getMany } from '../data/helpers.js';
import { requireStudent } from '../middleware/auth.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();

// GET /api/me/dashboard  -> the student's own reports and claims
router.get(
  '/dashboard',
  requireStudent,
  asyncHandler(async (req, res) => {
    const [items, claims] = await Promise.all([listItemsByUser(req.user.id), listClaimsByUser(req.user.id)]);
    const claimedItems = await getMany('items', claims.map((c) => c.itemId));

    res.json({
      items: items.map(serializeItem),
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
            verificationAnswer: c.verificationAnswer,
            adminNote: c.adminNote || '',
            status: c.status,
            createdAt: c.createdAt,
          };
        }),
    });
  })
);

export default router;
