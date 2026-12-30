import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from './fakeFirebase.js';
import { removeImage, saveImage, serveImage } from '../src/utils/storage.js';

beforeEach(() => db._reset());

const photo = { originalname: 'My Photo.JPG', mimetype: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 1, 2, 3]) };

async function serve(filename) {
  const res = {
    statusCode: 200,
    headers: {},
    set(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    send(b) { this.body = b; return this; },
    sendFile(_path, _options, done) { done(new Error('ENOENT')); },
  };
  await serveImage({ params: { filename } }, res, (err) => { throw err; });
  return res;
}

test('a photo is stored in Firestore, served back unchanged, then removed', async () => {
  const name = await saveImage(photo);
  assert.match(name, /^[a-f0-9]{32}\.jpg$/);

  const ok = await serve(name);
  assert.equal(ok.headers['Content-Type'], 'image/jpeg');
  assert.deepEqual([...ok.body], [...photo.buffer]);

  await removeImage(name);
  assert.equal((await serve(name)).statusCode, 404);
});

test('unexpected photo names are refused', async () => {
  assert.equal((await serve('../.env')).statusCode, 404);
});
