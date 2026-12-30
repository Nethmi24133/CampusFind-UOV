import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db, getBucket } from '../firebase.js';
import { nowIso } from './http.js';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
const FILE_NAME = /^[a-f0-9]{32}\.(png|jpe?g|webp)$/;

// Photos go to Firebase Storage when FIREBASE_STORAGE_BUCKET is set, otherwise to the
// Firestore collection `itemPhotos`. Nothing is written to disk, because hosts such as
// Vercel do not keep files. Older photos in server/uploads can still be read.
const useBucket = () => !!config.firebase.storageBucket;
const photoDoc = (filename) => db.collection('itemPhotos').doc(filename);

/** Saves an uploaded file (multer memory storage) and returns its stored file name. */
export async function saveImage(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  const filename = `${crypto.randomUUID().replace(/-/g, '')}${ext}`; // never trust the original name

  if (useBucket()) {
    await getBucket()
      .file(`uploads/${filename}`)
      .save(file.buffer, { contentType: file.mimetype, resumable: false });
  } else {
    await photoDoc(filename).create({ data: file.buffer, createdAt: nowIso() });
  }
  return filename;
}

/** Best-effort removal of a stored photo. */
export async function removeImage(filename) {
  if (!filename || !FILE_NAME.test(filename)) return;
  try {
    if (useBucket()) await getBucket().file(`uploads/${filename}`).delete({ ignoreNotFound: true });
    else {
      await photoDoc(filename).delete();
      await fs.promises.unlink(path.join(config.uploadDir, filename));
    }
  } catch {
    /* already gone - ignore */
  }
}

/** GET /uploads/:filename - sends a photo from Firebase Storage, Firestore or the old uploads folder. */
export async function serveImage(req, res, next) {
  const { filename } = req.params;
  if (!FILE_NAME.test(filename)) return res.status(404).json({ message: 'Image not found' });

  const setHeaders = () => {
    res.set('Content-Type', MIME_BY_EXT[path.extname(filename)]);
    res.set('Cache-Control', 'public, max-age=604800');
  };

  try {
    if (useBucket()) {
      const file = getBucket().file(`uploads/${filename}`);
      const [exists] = await file.exists();
      if (!exists) return res.status(404).json({ message: 'Image not found' });
      setHeaders();
      file.createReadStream().on('error', next).pipe(res);
      return undefined;
    }

    const snap = await photoDoc(filename).get();
    if (snap.exists) {
      setHeaders();
      return res.send(Buffer.from(snap.data().data));
    }

    return res.sendFile(
      path.join(config.uploadDir, filename),
      { maxAge: '7d', dotfiles: 'deny' },
      (err) => {
        if (err && !res.headersSent) res.status(404).json({ message: 'Image not found' });
      }
    );
  } catch (err) {
    return next(err);
  }
}
