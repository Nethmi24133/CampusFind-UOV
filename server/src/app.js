import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { CAMPUS_LOCATIONS, CATEGORIES, config } from './config.js';
import authRoutes from './routes/auth.js';
import itemRoutes from './routes/items.js';
import meRoutes from './routes/me.js';
import adminRoutes from './routes/admin.js';
import notificationRoutes from './routes/notifications.js';
import { errorHandler, notFoundApi } from './middleware/errors.js';
import { serveImage } from './utils/storage.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          // 'blob:' lets the report form preview a chosen photo before upload
          'img-src': ["'self'", 'data:', 'blob:'],
        },
      },
    })
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());

  // Item photos: streamed from server/uploads or from Firebase Storage
  app.get('/uploads/:filename', serveImage);

  // ---- API ----
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/meta', (_req, res) =>
    res.json({ locations: CAMPUS_LOCATIONS, categories: CATEGORIES })
  );
  app.use('/api/auth', authRoutes);
  app.use('/api/items', itemRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', notFoundApi);

  // ---- Serve the built React app in production ----
  const indexHtml = path.join(config.clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.clientDist));
    // React Router handles every non-API route
    app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => res.sendFile(indexHtml));
  }

  app.use(errorHandler);
  return app;
}
