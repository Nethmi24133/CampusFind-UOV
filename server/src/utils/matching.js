/**
 * Pure helper functions (no database access) used for
 *   1. the administrator's "match hint" when comparing a claim with the finder's private details, and
 *   2. smart lost <-> found match suggestions.
 *
 * They are deliberately simple and explainable: they only HELP a human decide.
 * The administrator always makes the final decision.
 */

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'was', 'has', 'have', 'had', 'this', 'that', 'from', 'are', 'you',
  'your', 'its', 'not', 'but', 'all', 'any', 'near', 'left', 'found', 'lost', 'item', 'color',
  'colour', 'there', 'inside', 'some', 'one', 'two',
]);

/** Lower-case words of 3+ letters/digits (works for English, Sinhala and Tamil text). */
export function tokenize(text) {
  const words = String(text || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return [...new Set(words)];
}

/** "wallet" ~ "wallets", "key" ~ "keys": equal, or one is the other plus a short ending. */
export function tokensMatch(a, b) {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return long.startsWith(short) && (short.length >= 4 || long.length - short.length <= 1);
}

/**
 * Compares the finder's private details with the claimant's answer.
 * Returns null when there is nothing to compare, otherwise
 * { matched: [words], total, percent, level: 'strong' | 'partial' | 'weak' }.
 */
export function matchHint(privateText, answerText) {
  const secretWords = tokenize(privateText);
  if (secretWords.length === 0) return null;

  const answerWords = tokenize(answerText);
  const matched = secretWords.filter((s) => answerWords.some((a) => tokensMatch(s, a)));
  const ratio = matched.length / secretWords.length;

  return {
    matched,
    total: secretWords.length,
    percent: Math.round(ratio * 100),
    level: ratio >= 0.6 ? 'strong' : ratio >= 0.3 ? 'partial' : 'weak',
  };
}

export const MATCH_THRESHOLD = 4;

/**
 * How likely is it that a lost report and a found report are the same object?
 * Same category is required. Then: same location +2, dates within 14 days +1,
 * each shared word in title/colour +1 (max 3).  >= MATCH_THRESHOLD counts as a match.
 */
export function matchScore(a, b) {
  if (!a || !b || a.category !== b.category) return 0;

  let score = 0;
  if (a.location === b.location) score += 2;

  const days = Math.abs(Date.parse(a.itemDate) - Date.parse(b.itemDate)) / 86_400_000;
  if (Number.isFinite(days) && days <= 14) score += 1;

  const wordsA = tokenize(`${a.title} ${a.color}`);
  const wordsB = tokenize(`${b.title} ${b.color}`);
  const shared = wordsA.filter((x) => wordsB.some((y) => tokensMatch(x, y))).length;
  score += Math.min(3, shared);

  return score;
}
