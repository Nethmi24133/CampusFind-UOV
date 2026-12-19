import { Router } from 'express';
import { CAMPUS_LOCATIONS, CATEGORIES, ITEM_TYPES } from '../config.js';
import {
  createItem,
  deleteItemCascade,
  getItem,
  listItems,
  recentActiveItems,
  serializeItem,
} from '../data/items.js';
import { createClaim, hasClaimed } from '../data/claims.js';
import { notifyAboutMatches } from '../data/matches.js';
import { notify, notifyAdmins, safely } from '../data/notifications.js';
import { optionalAuth, requireStudent } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import { removeImage, saveImage } from '../utils/storage.js';
import { HttpError, assertId, assertMax, asyncHandler } from '../utils/http.js';

const router = Router();
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// GET /api/items/recent  -> latest 6 active reports for the home page
router.get(
  '/recent',
  asyncHandler(async (_req, res) => {
    res.json({ items: (await recentActiveItems(6)).map(serializeItem) });
  })
);

// GET /api/items?type=&category=&location=&q=
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const type = str(req.query.type);
    const items = await listItems({
      type: ITEM_TYPES.includes(type) ? type : '',
      category: str(req.query.category),
      location: str(req.query.location),
      q: str(req.query.q).slice(0, 100),
    });
    res.json({ items: items.map(serializeItem) });
  })
);

// GET /api/items/:id  -> public details only (+ flags about the current viewer)
router.get(
  '/:id',
  optionalAuth,
  asyncHandler(async (req, res) => {
    assertId(req.params.id);
    const item = await getItem(req.params.id);
    if (!item) throw new HttpError(404, 'Item not found');

    const viewer = req.user;
    res.json({
      item: serializeItem(item),
      isOwner: !!viewer && item.userId === viewer.id,
      hasClaimed: !!viewer && (await hasClaimed(item.id, viewer.id)),
    });
  })
);

// POST /api/items  (multipart/form-data) -> create lost/found report
router.post(
  '/',
  requireStudent,
  uploadImage,
  asyncHandler(async (req, res) => {
    const type = str(req.body.type);
    const title = str(req.body.title);
    const category = str(req.body.category);
    const color = str(req.body.color);
    const location = str(req.body.location);
    const itemDate = str(req.body.itemDate);
    const publicDescription = str(req.body.publicDescription);
    const privateVerification = str(req.body.privateVerification);
    const verificationQuestion = str(req.body.verificationQuestion);

    if (!ITEM_TYPES.includes(type)) throw new HttpError(400, 'Invalid item type');
    if (!title || !category || !location || !itemDate || !publicDescription) {
      throw new HttpError(400, 'Please complete all required fields.');
    }
    if (!CATEGORIES.includes(category)) throw new HttpError(400, 'Please choose a valid category.');
    if (!CAMPUS_LOCATIONS.includes(location)) throw new HttpError(400, 'Please choose a valid campus location.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(itemDate)) throw new HttpError(400, 'Please enter a valid date.');
    if (type === 'found' && !privateVerification) {
      throw new HttpError(400, 'Found items need private verification details for the administrator.');
    }
    if (type === 'found' && !verificationQuestion) {
      throw new HttpError(400, 'Please add a verification question that only the real owner can answer.');
    }
    assertMax(verificationQuestion, 300, 'Verification question');
    assertMax(title, 120, 'Item name');
    assertMax(color, 60, 'Color');
    assertMax(publicDescription, 2000, 'Description');
    assertMax(privateVerification, 2000, 'Verification details');

    // Save the photo only after every check passed (no orphaned files).
    const imageFilename = req.file ? await saveImage(req.file) : null;
    let item;
    try {
      item = await createItem(
        {
          userId: req.user.id,
          type,
          title,
          category,
          color,
          location,
          itemDate,
          publicDescription,
          imageFilename,
          ...(type === 'found' ? { verificationQuestion } : {}),
        },
        type === 'found' ? privateVerification : null
      );
    } catch (err) {
      await removeImage(imageFilename);
      throw err;
    }

    // Smart match suggestions (best effort: never blocks the report).
    await safely(notifyAboutMatches(item));

    res.status(201).json({
      message: `${type === 'lost' ? 'Lost' : 'Found'} item report published successfully.`,
      item: serializeItem(item),
    });
  })
);

// DELETE /api/items/:id  -> owner deletes their own report
router.delete(
  '/:id',
  requireStudent,
  asyncHandler(async (req, res) => {
    assertId(req.params.id);
    const item = await getItem(req.params.id);
    if (!item || item.userId !== req.user.id) throw new HttpError(403, 'Not authorized');

    await deleteItemCascade(item.id);
    await removeImage(item.imageFilename);
    res.json({ message: 'Report deleted.' });
  })
);

// POST /api/items/:id/claim  -> submit ownership claim for a FOUND item
router.post(
  '/:id/claim',
  requireStudent,
  asyncHandler(async (req, res) => {
    assertId(req.params.id);
    const verificationAnswer = str(req.body.verificationAnswer);
    if (!verificationAnswer) throw new HttpError(400, 'Please provide ownership verification details.');
    assertMax(verificationAnswer, 3000, 'Verification details');

    const claim = await createClaim({ itemId: req.params.id, userId: req.user.id, verificationAnswer });

    await safely(
      Promise.all([
        notifyAdmins({
          type: 'claim_submitted',
          title: 'New ownership claim',
          message: `A claim was submitted for “${claim.itemTitle}”. Please review it.`,
          link: '/admin',
        }),
        notify(claim.finderId, {
          type: 'claim_on_your_item',
          title: 'Someone claimed your found item',
          message: `A student submitted an ownership claim for “${claim.itemTitle}”. The administrator will verify it.`,
          link: '/dashboard',
        }),
      ])
    );

    res.status(201).json({ message: 'Claim submitted. The administrator will verify your details.' });
  })
);

export default router;
