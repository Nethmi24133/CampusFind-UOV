import { Router } from 'express';
import {
  adminStats,
  deleteItemCascade,
  getItem,
  getSecrets,
  latestItems,
  markReturned,
  serializeItem,
} from '../data/items.js';
import { decideClaim, listClaimsByStatus } from '../data/claims.js';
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
      listClaimsByStatus('pending'),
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

// PATCH /api/admin/claims/:id   body: { action: 'approved' | 'rejected', adminNote }
router.patch(
  '/claims/:id',
  asyncHandler(async (req, res) => {
    assertClaimId(req.params.id);
    const { action } = req.body;
    if (!['approved', 'rejected'].includes(action)) throw new HttpError(400, 'Invalid action');
    const adminNote = typeof req.body.adminNote === 'string' ? req.body.adminNote.trim() : '';
    assertMax(adminNote, 500, 'Admin note');

    await decideClaim({ claimIdValue: req.params.id, action, adminNote });

    res.json({
      message:
        action === 'approved'
          ? 'Claim approved. The item is authorized for return; mark it Returned after handover.'
          : 'Claim rejected.',
    });
  })
);

// PATCH /api/admin/items/:id/mark-returned
router.patch(
  '/items/:id/mark-returned',
  asyncHandler(async (req, res) => {
    assertId(req.params.id);
    await markReturned(req.params.id);
    res.json({ message: 'Item handover completed and marked as Returned.' });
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
