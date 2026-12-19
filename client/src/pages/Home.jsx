import { Link } from 'react-router-dom';
import { api, useLoad } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import ItemCard from '../components/ItemCard.jsx';

export default function Home() {
  const { isLoggedIn, isAdmin } = useAuth();
  const { loading, data } = useLoad(() => api.get('/api/items/recent'), []);
  const items = data?.items || [];

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">University of Vavuniya</span>
            <h1>Lost it on campus? Let’s help it find its way back.</h1>
            <p>
              Report lost or found items, browse recent reports, and use a simple admin-verified claim
              process to return items safely.
            </p>
            <div className="hero-actions">
              {isLoggedIn && !isAdmin ? (
                <>
                  <Link className="btn primary" to="/report/lost">Report Lost Item</Link>
                  <Link className="btn secondary" to="/report/found">Report Found Item</Link>
                </>
              ) : (
                <>
                  <Link className="btn primary" to="/items">Browse Items</Link>
                  {!isLoggedIn && (
                    <Link className="btn secondary" to="/register">Create Student Account</Link>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="hero-panel">
            <div className="hero-panel-head">
              <span className="status-dot"></span>
              <span>Simple campus procedure</span>
            </div>
            <div className="step"><b>1</b><div><strong>Report</strong><span>Add a lost or found item.</span></div></div>
            <div className="step"><b>2</b><div><strong>Recognize</strong><span>Students browse photos and basic details.</span></div></div>
            <div className="step"><b>3</b><div><strong>Claim</strong><span>Possible owner gives private proof.</span></div></div>
            <div className="step"><b>4</b><div><strong>Verify &amp; Return</strong><span>Admin approves before return.</span></div></div>
          </div>
        </div>
      </section>

      <section className="quick-actions">
        <div className="container quick-grid">
          <Link className="quick-card lost-card" to="/items?type=lost">
            <span>Lost something?</span><strong>Browse Lost Reports →</strong>
          </Link>
          <Link className="quick-card found-card" to="/items?type=found">
            <span>Looking for a found item?</span><strong>Browse Found Items →</strong>
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-heading">
            <div><span className="eyebrow">Recent campus reports</span><h2>Latest items</h2></div>
            <Link className="text-link" to="/items">View all →</Link>
          </div>

          {loading ? (
            <div className="loading">Loading…</div>
          ) : (
            <div className="card-grid">
              {items.length ? (
                items.map((item) => <ItemCard key={item.id} item={item} />)
              ) : (
                <div className="empty-state">
                  <h3>No active reports yet</h3>
                  <p>New lost and found reports will appear here.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="section soft-section">
        <div className="container privacy-grid">
          <div>
            <span className="eyebrow">Safe by design</span>
            <h2>Enough information to recognize. Not enough to fake a claim.</h2>
          </div>
          <p>
            Public pages show the item photo and basic details only. Private identifying information is
            kept for administrator verification and is never shown to other students.
          </p>
        </div>
      </section>
    </>
  );
}
