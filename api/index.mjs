// Vercel entry point: runs the Express API as one function (see vercel.json).
// Local development still uses server/src/server.js.
import { createApp } from '../server/src/app.js';
import { ensureAdmin } from '../server/src/seedAdmin.js';

const app = createApp();
let ready = null;

export default async function handler(req, res) {
  try {
    ready ??= ensureAdmin(); // once per running instance
    await ready;
  } catch (err) {
    ready = null; // try again on the next request
    console.error('Startup failed:', err);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: 'The server could not start. Please try again shortly.' }));
    return;
  }
  app(req, res);
}
