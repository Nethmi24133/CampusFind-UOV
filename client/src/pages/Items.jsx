import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, useLoad, useMeta } from '../api/client.js';
import ItemCard from '../components/ItemCard.jsx';

export default function Items() {
  const { categories, locations } = useMeta();
  const [params, setParams] = useSearchParams();

  const applied = {
    q: params.get('q') || '',
    type: params.get('type') || '',
    category: params.get('category') || '',
    location: params.get('location') || '',
  };

  // The form edits a draft; "Search" copies it into the URL (shareable links).
  const [draft, setDraft] = useState(applied);
  useEffect(() => setDraft(applied), [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = new URLSearchParams(
    Object.entries(applied).filter(([, v]) => v)
  ).toString();
  const { loading, error, data } = useLoad(() => api.get(`/api/items?${query}`), [query]);
  const items = data?.items || [];

  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));

  function onSubmit(e) {
    e.preventDefault();
    setParams(Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim())));
  }

  return (
    <section className="section">
      <div className="container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Campus reports</span>
            <h1>Browse Lost &amp; Found Items</h1>
            <p className="muted">Only basic public details are shown here.</p>
          </div>
        </div>

        <form className="filters" onSubmit={onSubmit}>
          <input type="search" placeholder="Search item, color..." value={draft.q} onChange={set('q')} />
          <select value={draft.type} onChange={set('type')}>
            <option value="">Lost &amp; Found</option>
            <option value="lost">Lost</option>
            <option value="found">Found</option>
          </select>
          <select value={draft.category} onChange={set('category')}>
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={draft.location} onChange={set('location')}>
            <option value="">All Locations</option>
            {locations.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <button className="btn primary" type="submit">Search</button>
          <button className="btn ghost" type="button" onClick={() => setParams({})}>Reset</button>
        </form>

        {loading ? (
          <div className="loading">Loading…</div>
        ) : error ? (
          <div className="empty-state"><h3>Could not load reports</h3><p>{error.message}</p></div>
        ) : (
          <div className="card-grid">
            {items.length ? (
              items.map((item) => <ItemCard key={item.id} item={item} detailed />)
            ) : (
              <div className="empty-state">
                <h3>No matching reports</h3>
                <p>Try a different search or filter.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
