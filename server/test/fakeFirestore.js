// A small in-memory stand-in for Firestore, just big enough for CampusFind's data layer.
// It mimics the rules that matter: create() fails if the document exists (code 6),
// update() fails if it does not (code 5), transactions must read BEFORE they write,
// batches are all-or-nothing.
import crypto from 'node:crypto';

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const autoId = () =>
  Array.from(crypto.randomBytes(20), (b) => ID_CHARS[b % ID_CHARS.length]).join('');

const fail = (code, message) => Object.assign(new Error(message), { code });
const clone = (v) => structuredClone(v);

class DocSnap {
  constructor(ref, data) {
    this.ref = ref;
    this.id = ref.id;
    this._data = data;
    this.exists = data !== undefined;
  }
  data() {
    return this.exists ? clone(this._data) : undefined;
  }
}

class QuerySnap {
  constructor(docs) {
    this.docs = docs;
    this.size = docs.length;
    this.empty = docs.length === 0;
  }
}

class Query {
  constructor(db, collection, filters = [], order = null, max = null) {
    this.db = db;
    this.collection = collection;
    this.filters = filters;
    this.order = order;
    this.max = max;
  }
  where(field, op, value) {
    if (op !== '==') throw new Error(`fake Firestore: operator ${op} is not supported`);
    return new Query(this.db, this.collection, [...this.filters, { field, value }], this.order, this.max);
  }
  orderBy(field, dir = 'asc') {
    return new Query(this.db, this.collection, this.filters, { field, dir }, this.max);
  }
  limit(n) {
    return new Query(this.db, this.collection, this.filters, this.order, n);
  }
  _run() {
    const store = this.db._store(this.collection);
    let rows = [...store.entries()].filter(([, data]) =>
      this.filters.every((f) => data[f.field] === f.value)
    );
    if (this.order) {
      const { field, dir } = this.order;
      rows.sort(([, a], [, b]) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0));
      if (dir === 'desc') rows.reverse();
    }
    if (this.max != null) rows = rows.slice(0, this.max);
    return rows.map(([id, data]) => new DocSnap(new DocRef(this.db, this.collection, id), data));
  }
  async get() {
    return new QuerySnap(this._run());
  }
  count() {
    return { get: async () => ({ data: () => ({ count: this._run().length }) }) };
  }
}

class CollectionRef extends Query {
  doc(id) {
    return new DocRef(this.db, this.collection, id || autoId());
  }
  async add(data) {
    const ref = this.doc();
    await ref.create(data);
    return ref;
  }
}

class DocRef {
  constructor(db, collection, id) {
    this.db = db;
    this.collection = collection;
    this.id = id;
  }
  async get() {
    return new DocSnap(this, this.db._store(this.collection).get(this.id));
  }
  create(data) {
    return this.db._apply([{ op: 'create', ref: this, data }]);
  }
  set(data) {
    return this.db._apply([{ op: 'set', ref: this, data }]);
  }
  update(data) {
    return this.db._apply([{ op: 'update', ref: this, data }]);
  }
  delete() {
    return this.db._apply([{ op: 'delete', ref: this }]);
  }
}

export class FakeFirestore {
  constructor() {
    this.collections = new Map();
  }
  _reset() {
    this.collections.clear();
  }
  _store(name) {
    if (!this.collections.has(name)) this.collections.set(name, new Map());
    return this.collections.get(name);
  }
  settings() {}
  collection(name) {
    return new CollectionRef(this, name);
  }
  async getAll(...refs) {
    return Promise.all(refs.map((r) => r.get()));
  }

  /** Validate every write first, then apply them all (atomic). */
  _apply(writes) {
    const seen = new Map(); // simulate state changes inside the same batch
    const exists = (ref) => {
      const key = `${ref.collection}/${ref.id}`;
      return seen.has(key) ? seen.get(key) : this._store(ref.collection).has(ref.id);
    };
    for (const w of writes) {
      const key = `${w.ref.collection}/${w.ref.id}`;
      if (w.op === 'create' && exists(w.ref)) throw fail(6, `ALREADY_EXISTS: ${key}`);
      if (w.op === 'update' && !exists(w.ref)) throw fail(5, `NOT_FOUND: ${key}`);
      seen.set(key, w.op !== 'delete');
    }
    for (const w of writes) {
      const store = this._store(w.ref.collection);
      if (w.op === 'create' || w.op === 'set') store.set(w.ref.id, clone(w.data));
      else if (w.op === 'update') store.set(w.ref.id, { ...store.get(w.ref.id), ...clone(w.data) });
      else store.delete(w.ref.id);
    }
    return Promise.resolve();
  }

  batch() {
    const writes = [];
    const add = (op) => (ref, data) => {
      writes.push({ op, ref, data });
    };
    return {
      create: add('create'),
      set: add('set'),
      update: add('update'),
      delete: (ref) => writes.push({ op: 'delete', ref }),
      commit: () => this._apply(writes),
    };
  }

  async runTransaction(fn) {
    const writes = [];
    const tx = {
      get: async (target) => {
        if (writes.length) {
          throw fail(3, 'Firestore transactions require all reads to be executed before all writes.');
        }
        return target.get();
      },
      create: (ref, data) => writes.push({ op: 'create', ref, data }),
      set: (ref, data) => writes.push({ op: 'set', ref, data }),
      update: (ref, data) => writes.push({ op: 'update', ref, data }),
      delete: (ref) => writes.push({ op: 'delete', ref }),
    };
    const result = await fn(tx);
    await this._apply(writes);
    return result;
  }
}
