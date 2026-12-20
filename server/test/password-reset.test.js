import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from './fakeFirebase.js';
import { call } from './harness.js';
import { createUser, findUserByEmail } from '../src/data/users.js';
import { config } from '../src/config.js';
import authRouter from '../src/routes/auth.js';
import meRouter from '../src/routes/me.js';

const mailbox = globalThis.__mailbox;
let alice;

beforeEach(async () => {
  db._reset();
  mailbox.length = 0;
  globalThis.__mailFails = false;
  alice = await createUser({ name: 'Alice <b>', studentId: 'S2', email: 'alice@x.lk', passwordHash: 'h:OldPassword1' });
});

const lastCode = () => mailbox.at(-1).text.match(/\b(\d{6})\b/)[1];
const forgot = (email = 'alice@x.lk') => call(authRouter, 'POST', '/forgot-password', { body: { email } });
const verify = (code, email = 'alice@x.lk') => call(authRouter, 'POST', '/verify-reset-code', { body: { email, code } });
const reset = (code, password = 'NewPassword9', email = 'alice@x.lk') =>
  call(authRouter, 'POST', '/reset-password', { body: { email, code, password } });
const login = (password, email = 'alice@x.lk') => call(authRouter, 'POST', '/login', { body: { email, password } });

test('happy path: e-mail code -> verify -> new password -> old password stops working', async () => {
  const res = await forgot();
  assert.equal(res.status, 200);
  assert.equal(mailbox.length, 1);
  assert.equal(mailbox[0].to, 'alice@x.lk');
  assert.match(mailbox[0].subject, /reset code/i);
  assert.equal(mailbox[0].html.includes('<b>'), false); // user-controlled name is escaped in the HTML mail
  const code = lastCode();

  assert.equal((await verify(code)).status, 200);
  assert.equal((await verify(code)).status, 200); // verifying does not use the code up

  const done = await reset(code);
  assert.equal(done.status, 200);

  assert.equal((await login('OldPassword1')).status, 401);
  assert.equal((await login('NewPassword9')).status, 200);
});

test('the code works only once', async () => {
  await forgot();
  const code = lastCode();
  assert.equal((await reset(code, 'FirstNewPass1')).status, 200);
  assert.equal((await reset(code, 'SecondNewPass2')).status, 400);
  assert.equal((await login('FirstNewPass1')).status, 200);
});

test('wrong code, wrong format, unknown e-mail: all refused (and unknown e-mail looks the same as a real one)', async () => {
  const real = await forgot();
  const unknown = await forgot('nobody@x.lk');
  assert.equal(unknown.status, 200);
  assert.equal(real.status, 200);
  assert.equal(mailbox.length, 1); // nothing sent to the unknown address

  const code = lastCode();
  const wrong = code === '000000' ? '111111' : '000000';
  const bad = await verify(wrong);
  const ghost = await verify(wrong, 'nobody@x.lk');
  assert.equal(bad.status, 400);
  assert.equal(ghost.status, 400);
  assert.equal(bad.body.message, ghost.body.message); // identical message: no account enumeration

  assert.equal((await verify('12ab56')).status, 400);
  assert.equal((await call(authRouter, 'POST', '/forgot-password', { body: { email: 'not-an-email' } })).status, 400);
  assert.equal((await reset(code, 'short')).status, 400); // password too short
  assert.equal((await login('NewPassword9')).status, 401); // nothing changed
});

test('5 wrong guesses lock the code, even the right one is then refused', async () => {
  await forgot();
  const code = lastCode();
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i += 1) assert.equal((await verify(wrong)).status, 400);
  assert.equal((await verify(code)).status, 400);
  assert.equal((await reset(code)).status, 400);
});

test('a code expires after 10 minutes', async () => {
  await forgot();
  const code = lastCode();
  const record = (await db.collection('passwordResets').doc(alice.id).get()).data();
  await db.collection('passwordResets').doc(alice.id).update({ expiresAt: Date.now() - 1000 });
  assert.equal(record.codeHash.includes(code), false); // the code itself is never stored
  assert.equal((await verify(code)).status, 400);
});

test('a second request within a minute sends no second e-mail; later it replaces the old code', async () => {
  await forgot();
  await forgot();
  assert.equal(mailbox.length, 1);

  const first = lastCode();
  await db.collection('passwordResets').doc(alice.id).update({ sentAt: Date.now() - 61_000 });
  await forgot();
  assert.equal(mailbox.length, 2);
  const second = lastCode();
  if (first !== second) assert.equal((await verify(first)).status, 400); // old code is dead
  assert.equal((await verify(second)).status, 200);
});

test('a password reset logs out sessions that were opened before it', async () => {
  const stolenSession = Buffer.from(
    JSON.stringify({ sub: alice.id, role: 'student', iat: Math.floor(Date.now() / 1000) - 3600 })
  ).toString('base64url');
  assert.equal((await call(meRouter, 'GET', '/dashboard', { token: stolenSession })).status, 200);

  await forgot();
  await reset(lastCode());

  assert.equal((await call(meRouter, 'GET', '/dashboard', { token: stolenSession })).status, 401);
  const fresh = Buffer.from(
    JSON.stringify({ sub: alice.id, role: 'student', iat: Math.floor(Date.now() / 1000) + 5 })
  ).toString('base64url');
  assert.equal((await call(meRouter, 'GET', '/dashboard', { token: fresh })).status, 200); // new login works
});

test('there is no change-password endpoint any more', async () => {
  const res = await call(authRouter, 'POST', '/change-password', { user: alice, body: { currentPassword: 'x', newPassword: 'y' } });
  assert.equal(res.status, 404);
});

test('e-mail delivery problems never reveal anything to the visitor', async () => {
  globalThis.__mailFails = true;
  const res = await forgot();
  assert.equal(res.status, 200);
});

test('without SMTP: development prints the code, production refuses', async () => {
  const saved = { smtp: { ...config.smtp }, prod: config.isProduction };
  config.smtp.host = '';
  try {
    const dev = await forgot();
    assert.equal(dev.status, 200);
    assert.ok(dev.body.devNote);
    assert.equal(mailbox.length, 0);

    config.isProduction = true;
    assert.equal((await forgot()).status, 503);
  } finally {
    Object.assign(config.smtp, saved.smtp);
    config.isProduction = saved.prod;
  }
});

test('registration uses the same 8-character minimum', async () => {
  const body = { name: 'Bob', studentId: 'S9', email: 'bob@x.lk' };
  assert.equal((await call(authRouter, 'POST', '/register', { body: { ...body, password: 'short12' } })).status, 400);
  assert.equal((await call(authRouter, 'POST', '/register', { body: { ...body, password: 'longenough1' } })).status, 201);
  assert.equal((await findUserByEmail('bob@x.lk')).role, 'student');
});
