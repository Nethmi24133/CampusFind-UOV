import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from './fakeFirebase.js';
import { createUser } from '../src/data/users.js';
import { createItem, getItem, getSecrets, serializeItem, adminStats } from '../src/data/items.js';
import {
  createClaim, decideClaim, replyToClaim, completeHandover, listActiveClaims,
} from '../src/data/claims.js';
import {
  notifyMany, listNotifications, unreadCount, markRead, markAllRead, notifyAdmins,
} from '../src/data/notifications.js';
import { notifyAboutMatches, findMatches } from '../src/data/matches.js';

let admin, finder, alice, bob;

const foundData = (userId, over = {}) => ({
  userId, type: 'found', title: 'Black wallet', category: 'Wallet / Purse', color: 'Black',
  location: 'Main Library', itemDate: '2026-11-02', publicDescription: 'A black wallet',
  verificationQuestion: 'What is inside the wallet?', imageFilename: null, ...over,
});
const lostData = (userId, over = {}) => ({ ...foundData(userId), type: 'lost', verificationQuestion: '', ...over });
const rejects = (promise, status) =>
  assert.rejects(promise, (e) => { assert.equal(e.status, status, e.message); return true; });

beforeEach(async () => {
  db._reset();
  admin = await createUser({ name: 'Admin', email: 'admin@x.lk', passwordHash: 'h', role: 'admin' });
  finder = await createUser({ name: 'Finder', studentId: 'S1', email: 'f@x.lk', passwordHash: 'h' });
  alice = await createUser({ name: 'Alice', studentId: 'S2', email: 'a@x.lk', passwordHash: 'h' });
  bob = await createUser({ name: 'Bob', studentId: 'S3', email: 'b@x.lk', passwordHash: 'h' });
});

const newFound = () => createItem(foundData(finder.id), 'Two library cards and a red sticker');

// ---------------------------------------------------------------- privacy
test('private details are stored apart from the item and never serialized', async () => {
  const item = await newFound();
  assert.equal(JSON.stringify(serializeItem(item)).includes('red sticker'), false);
  assert.equal((await getSecrets([item.id])).get(item.id), 'Two library cards and a red sticker');
  assert.equal(serializeItem(item).verificationQuestion, 'What is inside the wallet?');
});

// ---------------------------------------------------------------- claim creation rules
test('claim rules: one per student, not own item, found items only', async () => {
  const item = await newFound();
  await createClaim({ itemId: item.id, userId: alice.id, verificationAnswer: 'cards' });
  assert.equal((await getItem(item.id)).status, 'claim_pending');

  await rejects(createClaim({ itemId: item.id, userId: alice.id, verificationAnswer: 'again' }), 409);
  await rejects(createClaim({ itemId: item.id, userId: finder.id, verificationAnswer: 'mine' }), 400);

  const lost = await createItem(lostData(alice.id), null);
  await rejects(createClaim({ itemId: lost.id, userId: bob.id, verificationAnswer: 'x' }), 400);
});

// ---------------------------------------------------------------- full workflow
test('needs_info loop: ask -> reply -> back to pending, with a timeline', async () => {
  const item = await newFound();
  const { id } = await createClaim({ itemId: item.id, userId: alice.id, verificationAnswer: 'cards' });

  await rejects(decideClaim({ claimIdValue: id, action: 'needs_info', adminNote: '' }), 400);
  const asked = await decideClaim({ claimIdValue: id, action: 'needs_info', adminNote: 'Which cards?' });
  assert.equal(asked.claimantId, alice.id);

  let [claim] = await listActiveClaims();
  assert.equal(claim.status, 'needs_info');
  assert.equal((await getItem(item.id)).status, 'claim_pending');

  await rejects(replyToClaim({ claimIdValue: id, userId: bob.id, message: 'hi' }), 404); // not his claim
  await replyToClaim({ claimIdValue: id, userId: alice.id, message: 'Library card and bus pass' });
  await rejects(replyToClaim({ claimIdValue: id, userId: alice.id, message: 'again' }), 409);

  [claim] = await listActiveClaims();
  assert.equal(claim.status, 'pending');
  assert.deepEqual(claim.events.map((e) => e.type), ['submitted', 'info_requested', 'info_provided']);
});

test('approve: item authorized, other claimants rejected, 6-digit code created', async () => {
  const item = await newFound();
  const a = await createClaim({ itemId: item.id, userId: alice.id, verificationAnswer: 'cards' });
  const b = await createClaim({ itemId: item.id, userId: bob.id, verificationAnswer: 'money' });

  const res = await decideClaim({ claimIdValue: a.id, action: 'approved', adminNote: 'Matches' });
  assert.deepEqual(res.rejectedOthers.map((r) => r.claimantId), [bob.id]);
  assert.equal((await getItem(item.id)).status, 'return_authorized');

  const claims = await db.collection('claims').get();
  const approved = claims.docs.find((d) => d.id === a.id).data();
  const rejected = claims.docs.find((d) => d.id === b.id).data();
  assert.match(approved.handoverCode, /^\d{6}$/);
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.handoverCode, undefined);

  await rejects(decideClaim({ claimIdValue: a.id, action: 'approved', adminNote: '' }), 409);
  const carol = await createUser({ name: 'Carol', studentId: 'S4', email: 'c@x.lk', passwordHash: 'h' });
  await rejects(createClaim({ itemId: item.id, userId: carol.id, verificationAnswer: 'x' }), 409);
});

test('reject: item re-opens only when no other claim is still active', async () => {
  const item = await newFound();
  const a = await createClaim({ itemId: item.id, userId: alice.id, verificationAnswer: 'x' });
  const b = await createClaim({ itemId: item.id, userId: bob.id, verificationAnswer: 'y' });

  await decideClaim({ claimIdValue: a.id, action: 'rejected', adminNote: 'No' });
  assert.equal((await getItem(item.id)).status, 'claim_pending'); // Bob's claim is still open

  await decideClaim({ claimIdValue: b.id, action: 'rejected', adminNote: 'No' });
  assert.equal((await getItem(item.id)).status, 'open');
});

test('handover needs the claimant\'s code', async () => {
  const item = await newFound();
  const a = await createClaim({ itemId: item.id, userId: alice.id, verificationAnswer: 'cards' });
  await rejects(completeHandover({ itemId: item.id, code: '000000' }), 409); // not authorized yet
  await decideClaim({ claimIdValue: a.id, action: 'approved', adminNote: '' });

  const stored = (await db.collection('claims').doc(a.id).get()).data().handoverCode;
  const wrong = stored === '123456' ? '654321' : '123456';
  await rejects(completeHandover({ itemId: item.id, code: wrong }), 403);
  await rejects(completeHandover({ itemId: item.id, code: '' }), 403);
  assert.equal((await getItem(item.id)).status, 'return_authorized');

  const done = await completeHandover({ itemId: item.id, code: ` ${stored} ` });
  assert.equal(done.claimantId, alice.id);
  assert.equal(done.finderId, finder.id);
  assert.equal((await getItem(item.id)).status, 'returned');

  const claim = (await db.collection('claims').doc(a.id).get()).data();
  assert.equal(claim.events.at(-1).type, 'returned');
  await rejects(completeHandover({ itemId: item.id, code: stored }), 409);
});

test('admin stats count active work and the return rate', async () => {
  const item = await newFound();
  await newFound();
  await createItem(lostData(alice.id), null);
  const a = await createClaim({ itemId: item.id, userId: alice.id, verificationAnswer: 'x' });
  await decideClaim({ claimIdValue: a.id, action: 'needs_info', adminNote: 'more?' });

  let stats = await adminStats();
  assert.deepEqual([stats.lost, stats.found, stats.claims, stats.waitingForClaimant], [1, 2, 1, 1]);

  await replyToClaim({ claimIdValue: a.id, userId: alice.id, message: 'details' });
  await decideClaim({ claimIdValue: a.id, action: 'approved', adminNote: '' });
  const code = (await db.collection('claims').doc(a.id).get()).data().handoverCode;
  await completeHandover({ itemId: item.id, code });

  stats = await adminStats();
  assert.deepEqual([stats.found, stats.returned, stats.returnRate], [1, 1, 50]);
});

// ---------------------------------------------------------------- notifications
test('notifications: list, unread count, mark read (own only), mark all', async () => {
  await notifyMany([alice.id, alice.id, bob.id], { type: 't', title: 'Hello', message: 'm', link: '/x' });
  assert.equal(await unreadCount(alice.id), 1); // duplicates removed
  assert.equal(await unreadCount(bob.id), 1);

  const [n] = await listNotifications(alice.id);
  await rejects(markRead(bob.id, n.id), 404); // somebody else's notification
  await markRead(alice.id, n.id);
  assert.equal(await unreadCount(alice.id), 0);

  await notifyMany([alice.id], { type: 't', title: '2', message: 'm' });
  await notifyMany([alice.id], { type: 't', title: '3', message: 'm' });
  assert.equal(await markAllRead(alice.id), 2);
  assert.equal(await unreadCount(alice.id), 0);
  assert.equal(await markAllRead(alice.id), 0);
});

test('notifyAdmins reaches administrators only', async () => {
  await notifyAdmins({ type: 'claim_submitted', title: 'New claim', message: 'm', link: '/admin' });
  assert.equal(await unreadCount(admin.id), 1);
  assert.equal(await unreadCount(alice.id), 0);
});

// ---------------------------------------------------------------- smart matching
test('a new FOUND item notifies the owner of a similar LOST report (not the finder)', async () => {
  await createItem(lostData(alice.id, { title: 'Black wallet', itemDate: '2026-11-01' }), null);
  await createItem(lostData(bob.id, { title: 'Grey umbrella', category: 'Other' }), null);

  const found = await newFound();
  const count = await notifyAboutMatches(found);
  assert.equal(count, 1);
  assert.equal(await unreadCount(alice.id), 1);
  assert.equal(await unreadCount(bob.id), 0);
  assert.equal((await listNotifications(alice.id))[0].link, `/item/${found.id}`);
});

test('a new LOST report finds existing similar FOUND items', async () => {
  const found = await newFound();
  const lost = await createItem(lostData(alice.id, { itemDate: '2026-11-03' }), null);

  const matches = await findMatches(lost);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].item.id, found.id);

  await notifyAboutMatches(lost);
  assert.equal(await unreadCount(alice.id), 1);
});

test('returned items are no longer suggested', async () => {
  const found = await newFound();
  await db.collection('items').doc(found.id).update({ status: 'returned' });
  const lost = await createItem(lostData(alice.id), null);
  assert.equal((await findMatches(lost)).length, 0);
});
