import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from './fakeFirebase.js';
import { call } from './harness.js';
import { createUser } from '../src/data/users.js';
import itemsRouter from '../src/routes/items.js';
import meRouter from '../src/routes/me.js';
import adminRouter from '../src/routes/admin.js';
import notificationsRouter from '../src/routes/notifications.js';

let admin, finder, alice, bob;

beforeEach(async () => {
  db._reset();
  admin = await createUser({ name: 'Admin', email: 'admin@x.lk', passwordHash: 'h', role: 'admin' });
  finder = await createUser({ name: 'Finder', studentId: 'S1', email: 'f@x.lk', passwordHash: 'h' });
  alice = await createUser({ name: 'Alice', studentId: 'S2', email: 'a@x.lk', passwordHash: 'h' });
  bob = await createUser({ name: 'Bob', studentId: 'S3', email: 'b@x.lk', passwordHash: 'h' });
});

const foundForm = (over = {}) => ({
  type: 'found', title: 'Black wallet', category: 'Wallet / Purse', color: 'Black',
  location: 'Main Library', itemDate: '2026-11-02', publicDescription: 'A black wallet near the desks',
  verificationQuestion: 'What is inside the wallet?',
  privateVerification: 'Two library cards and a red sticker', ...over,
});
const lostForm = (over = {}) => ({
  type: 'lost', title: 'Black wallet', category: 'Wallet / Purse', color: 'Black',
  location: 'Main Library', itemDate: '2026-11-01', publicDescription: 'Lost my black wallet', ...over,
});

const unread = async (user) => (await call(notificationsRouter, 'GET', '/unread-count', { user })).body.unread;

test('report validation: a FOUND report needs a verification question', async () => {
  const bad = await call(itemsRouter, 'POST', '/', { user: finder, body: foundForm({ verificationQuestion: '' }) });
  assert.equal(bad.status, 400);
  const noSecret = await call(itemsRouter, 'POST', '/', { user: finder, body: foundForm({ privateVerification: '' }) });
  assert.equal(noSecret.status, 400);
  const asAdmin = await call(itemsRouter, 'POST', '/', { user: admin, body: foundForm() });
  assert.equal(asAdmin.status, 401); // administrators cannot file reports
  const ok = await call(itemsRouter, 'POST', '/', { user: finder, body: foundForm() });
  assert.equal(ok.status, 201);
});

test('end-to-end: report -> claim -> more info -> approve -> handover code -> returned', async () => {
  // 1. finder publishes a found item
  const created = await call(itemsRouter, 'POST', '/', { user: finder, body: foundForm() });
  const itemId = created.body.item.id;
  const claimId = `${itemId}_${alice.id}`;

  // 2. the public page shows the question but never the private answer
  const pub = await call(itemsRouter, 'GET', `/${itemId}`, {});
  assert.equal(pub.status, 200);
  assert.equal(pub.body.item.verificationQuestion, 'What is inside the wallet?');
  assert.equal(JSON.stringify(pub.body).includes('red sticker'), false);

  // 3. Alice claims; admin + finder are notified
  const claim = await call(itemsRouter, 'POST', `/${itemId}/claim`, {
    user: alice, body: { verificationAnswer: 'two library cards and a red sticker' },
  });
  assert.equal(claim.status, 201);
  assert.equal(await unread(admin), 1);
  assert.equal(await unread(finder), 1);
  assert.equal((await call(itemsRouter, 'POST', `/${itemId}/claim`, { user: alice, body: { verificationAnswer: 'again' } })).status, 409);

  // 4. admin dashboard: sees the private details + a match hint, never a handover code
  let dash = await call(adminRouter, 'GET', '/dashboard', { user: admin });
  assert.equal(dash.status, 200);
  assert.equal(dash.body.pendingClaims.length, 1);
  assert.equal(dash.body.pendingClaims[0].hint.level, 'strong');
  assert.equal(dash.body.pendingClaims[0].privateVerification, 'Two library cards and a red sticker');
  assert.equal(JSON.stringify(dash.body).includes('handoverCode'), false);

  // 5. students/visitors cannot use admin routes
  assert.equal((await call(adminRouter, 'GET', '/dashboard', { user: alice })).status, 403);
  assert.equal((await call(adminRouter, 'GET', '/dashboard', {})).status, 401);

  // 6. admin asks for more details (note is mandatory)
  const noNote = await call(adminRouter, 'PATCH', `/claims/${claimId}`, { user: admin, body: { action: 'needs_info' } });
  assert.equal(noNote.status, 400);
  const ask = await call(adminRouter, 'PATCH', `/claims/${claimId}`, {
    user: admin, body: { action: 'needs_info', adminNote: 'Which two cards?' },
  });
  assert.equal(ask.status, 200);

  let mine = await call(meRouter, 'GET', '/dashboard', { user: alice });
  assert.equal(mine.body.claims[0].status, 'needs_info');
  assert.equal(mine.body.claims[0].adminNote, 'Which two cards?');
  assert.equal(mine.body.claims[0].verificationQuestion, 'What is inside the wallet?');
  assert.equal(await unread(alice), 1);

  dash = await call(adminRouter, 'GET', '/dashboard', { user: admin });
  assert.equal(dash.body.pendingClaims[0].status, 'needs_info'); // still visible to the admin
  assert.equal(dash.body.stats.waitingForClaimant, 1);

  // 7. only the claimant can reply
  assert.equal((await call(meRouter, 'POST', `/claims/${claimId}/reply`, { user: bob, body: { message: 'hi' } })).status, 404);
  assert.equal((await call(meRouter, 'POST', `/claims/${claimId}/reply`, { user: alice, body: { message: '  ' } })).status, 400);
  const reply = await call(meRouter, 'POST', `/claims/${claimId}/reply`, { user: alice, body: { message: 'University library card and bus pass' } });
  assert.equal(reply.status, 200);
  assert.equal(await unread(admin), 2); // new claim + reply

  // 8. approve: Alice gets the handover code, the admin never sees it
  const approve = await call(adminRouter, 'PATCH', `/claims/${claimId}`, { user: admin, body: { action: 'approved', adminNote: 'Verified' } });
  assert.equal(approve.status, 200);
  mine = await call(meRouter, 'GET', '/dashboard', { user: alice });
  const code = mine.body.claims[0].handoverCode;
  assert.match(code, /^\d{6}$/);
  assert.deepEqual(mine.body.claims[0].events.map((e) => e.type), ['submitted', 'info_requested', 'info_provided', 'approved']);
  dash = await call(adminRouter, 'GET', '/dashboard', { user: admin });
  assert.equal(JSON.stringify(dash.body).includes(code), false);
  assert.equal(dash.body.approvedClaims.length, 1);
  assert.equal((await call(meRouter, 'GET', '/dashboard', { user: bob })).body.claims.length, 0);

  // 9. handover: wrong code is refused, correct code closes the case
  const wrong = code === '000000' ? '111111' : '000000';
  assert.equal((await call(adminRouter, 'PATCH', `/items/${itemId}/mark-returned`, { user: admin, body: { code: wrong } })).status, 403);
  assert.equal((await call(adminRouter, 'PATCH', `/items/${itemId}/mark-returned`, { user: admin, body: {} })).status, 403);
  const done = await call(adminRouter, 'PATCH', `/items/${itemId}/mark-returned`, { user: admin, body: { code } });
  assert.equal(done.status, 200);

  mine = await call(meRouter, 'GET', '/dashboard', { user: alice });
  assert.equal(mine.body.claims[0].handoverCode, ''); // hidden once handed over
  assert.equal(mine.body.claims[0].events.at(-1).type, 'returned');
  assert.equal((await call(itemsRouter, 'GET', `/${itemId}`, {})).body.item.status, 'returned');
  assert.equal((await call(adminRouter, 'GET', '/dashboard', { user: admin })).body.stats.returnRate, 100);

  // 10. notification centre
  const list = await call(notificationsRouter, 'GET', '/', { user: alice });
  assert.equal(list.status, 200);
  assert.ok(list.body.notifications.some((n) => n.type === 'item_returned'));
  assert.ok(list.body.unread >= 3);
  const first = list.body.notifications[0];
  assert.equal((await call(notificationsRouter, 'POST', `/${first.id}/read`, { user: bob })).status, 404);
  assert.equal((await call(notificationsRouter, 'POST', `/${first.id}/read`, { user: alice })).status, 200);
  assert.equal((await call(notificationsRouter, 'POST', '/read-all', { user: alice })).body.unread, 0);
  assert.equal(await unread(alice), 0);
  assert.equal((await call(notificationsRouter, 'GET', '/', {})).status, 401);
});

test('rejecting the only claim re-opens the item and tells the claimant', async () => {
  const itemId = (await call(itemsRouter, 'POST', '/', { user: finder, body: foundForm() })).body.item.id;
  await call(itemsRouter, 'POST', `/${itemId}/claim`, { user: alice, body: { verificationAnswer: 'a guess' } });
  const res = await call(adminRouter, 'PATCH', `/claims/${itemId}_${alice.id}`, { user: admin, body: { action: 'rejected', adminNote: 'Details do not match' } });
  assert.equal(res.status, 200);
  assert.equal((await call(itemsRouter, 'GET', `/${itemId}`, {})).body.item.status, 'open');
  assert.equal(await unread(alice), 1);
  // the already-decided claim cannot be decided again
  assert.equal((await call(adminRouter, 'PATCH', `/claims/${itemId}_${alice.id}`, { user: admin, body: { action: 'approved' } })).status, 409);
  // a malformed claim id is a clean 404, not a crash
  assert.equal((await call(adminRouter, 'PATCH', '/claims/not-a-claim', { user: admin, body: { action: 'approved' } })).status, 404);
});

test('smart matching: lost owner is notified and sees public match details only', async () => {
  const alicesLost = (await call(itemsRouter, 'POST', '/', { user: alice, body: lostForm() })).body.item;
  assert.equal(await unread(alice), 0); // nothing similar yet

  const found = (await call(itemsRouter, 'POST', '/', { user: finder, body: foundForm() })).body.item;
  assert.equal(await unread(alice), 1); // "possible match" notification
  const n = (await call(notificationsRouter, 'GET', '/', { user: alice })).body.notifications[0];
  assert.equal(n.type, 'possible_match');
  assert.equal(n.link, `/item/${found.id}`);

  const mine = await call(meRouter, 'GET', '/dashboard', { user: alice });
  const matches = mine.body.matches[alicesLost.id];
  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, found.id);
  assert.ok(['strong', 'possible'].includes(matches[0].strength));
  assert.equal(JSON.stringify(mine.body).includes('red sticker'), false);
  assert.equal(await unread(finder), 0); // the finder is not told about their own match
});
