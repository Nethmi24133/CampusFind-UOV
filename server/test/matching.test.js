import test from 'node:test';
import assert from 'node:assert/strict';
import { matchHint, matchScore, tokenize, MATCH_THRESHOLD } from '../src/utils/matching.js';

test('tokenize drops short words, stop words and duplicates', () => {
  assert.deepEqual(tokenize('The black Wallet, black!'), ['black', 'wallet']);
});

test('matchHint: strong when the claimant knows the private details', () => {
  const hint = matchHint('Red sticker on the back, two library cards inside', 'there is a red sticker and 2 library cards');
  assert.equal(hint.level, 'strong');
  assert.ok(hint.matched.includes('sticker'));
});

test('matchHint: weak for a guess, null when there is nothing to compare', () => {
  assert.equal(matchHint('Cracked screen, blue case, name Kamal', 'it is mine please').level, 'weak');
  assert.equal(matchHint('', 'anything'), null);
});

test('matchHint treats plural/singular as the same word', () => {
  assert.equal(matchHint('wallets keys', 'wallet key').percent, 100);
});

const lost = { category: 'Wallet / Purse', location: 'Main Library', itemDate: '2026-11-01', title: 'Black wallet', color: 'Black' };

test('matchScore: same category, place, date and words is a strong match', () => {
  const found = { ...lost, itemDate: '2026-11-02', title: 'Wallet (black)' };
  assert.ok(matchScore(lost, found) >= 5); // 2 place + 1 date + 2 shared words
});

test('matchScore: different category never matches', () => {
  assert.equal(matchScore(lost, { ...lost, category: 'Keys' }), 0);
});

test('matchScore: same category but nothing else in common stays below the threshold', () => {
  const other = { category: 'Wallet / Purse', location: 'Hostel Area', itemDate: '2026-01-01', title: 'Brown purse', color: 'Brown' };
  assert.ok(matchScore(lost, other) < MATCH_THRESHOLD);
});
