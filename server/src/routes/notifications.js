import { Router } from 'express';
import { listNotifications, markAllRead, markRead, unreadCount } from '../data/notifications.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, assertId } from '../utils/http.js';

const router = Router();
router.use(requireAuth); // students and administrators both have notifications

// GET /api/notifications  -> newest 50 + unread count
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [notifications, unread] = await Promise.all([
      listNotifications(req.user.id),
      unreadCount(req.user.id),
    ]);
    res.json({ notifications, unread });
  })
);

// GET /api/notifications/unread-count  -> small request used by the bell icon
router.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    res.json({ unread: await unreadCount(req.user.id) });
  })
);

// POST /api/notifications/read-all
router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await markAllRead(req.user.id);
    res.json({ unread: 0 });
  })
);

// POST /api/notifications/:id/read
router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    assertId(req.params.id, 'Notification');
    await markRead(req.user.id, req.params.id);
    res.json({ ok: true });
  })
);

export default router;
