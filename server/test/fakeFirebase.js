// Replaces src/firebase.js while the tests run (see test/loader.js).
import { FakeFirestore } from './fakeFirestore.js';
export const db = new FakeFirestore();
export const getBucket = () => {
  throw new Error('Firebase Storage is not available in tests');
};
