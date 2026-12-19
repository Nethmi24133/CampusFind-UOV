import { db } from '../firebase.js';
import { fromDoc } from './helpers.js';
import { MATCH_THRESHOLD, matchScore } from '../utils/matching.js';
import { notifyMany, notify } from './notifications.js';

const items = () => db.collection('items');

/** Open reports of the opposite type that look like `item`, best first. */
export async function findMatches(item, { limit = 5 } = {}) {
  const wanted = item.type === 'lost' ? 'found' : 'lost';
  // two equality filters: Firestore needs no extra index for this
  const snap = await items().where('type', '==', wanted).where('category', '==', item.category).get();

  return snap.docs
    .map(fromDoc)
    .filter((c) => c.id !== item.id && ['open', 'claim_pending'].includes(c.status))
    .map((c) => ({ item: c, score: matchScore(item, c) }))
    .filter((m) => m.score >= MATCH_THRESHOLD)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export const strengthOf = (score) => (score >= 5 ? 'strong' : 'possible');

/** Called after a new report is published: tells the people who may be affected. */
export async function notifyAboutMatches(item) {
  const matches = await findMatches(item, { limit: 10 });
  if (!matches.length) return 0;

  if (item.type === 'found') {
    // A new found item: warn every owner of a similar open LOST report.
    await Promise.all(
      matches
        .filter((m) => m.item.userId !== item.userId)
        .map((m) =>
          notify(m.item.userId, {
            type: 'possible_match',
            title: 'Possible match for your lost item',
            message: `A found item “${item.title}” was reported at ${item.location}. Compare it with your lost “${m.item.title}”.`,
            link: `/item/${item.id}`,
          })
        )
    );
  } else {
    // A new lost report: tell the owner that similar found items already exist.
    await notifyMany([item.userId], {
      type: 'possible_match',
      title: 'Possible matches found',
      message: `${matches.length} found item${matches.length > 1 ? 's' : ''} look similar to your lost “${item.title}”. Check your dashboard.`,
      link: '/dashboard',
    });
  }
  return matches.length;
}
