import { Link } from 'react-router-dom';
import { api, statusLabel, useLoad } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFlash } from '../context/FlashContext.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const { flash } = useFlash();
  const { loading, error, data, reload } = useLoad(() => api.get('/api/me/dashboard'), []);

  async function deleteItem(id) {
    if (!window.confirm('Delete this report? This action cannot be undone.')) return;
    try {
      const res = await api.delete(`/api/items/${id}`);
      flash(res.message, 'success');
      reload();
    } catch (err) {
      flash(err.message, 'error');
    }
  }

  const items = data?.items || [];
  const claims = data?.claims || [];

  return (
    <section className="section">
      <div className="container">
        <div className="section-heading dashboard-head">
          <div>
            <span className="eyebrow">Student Dashboard</span>
            <h1>Hello, {user.name}</h1>
            <p className="muted">Manage your reports and check the status of claims you submitted.</p>
          </div>
          <div className="dashboard-actions">
            <Link className="btn primary" to="/report/lost">+ Lost Item</Link>
            <Link className="btn secondary" to="/report/found">+ Found Item</Link>
          </div>
        </div>

        {loading ? (
          <div className="loading">Loading…</div>
        ) : error ? (
          <div className="empty-state"><h3>Could not load your dashboard</h3><p>{error.message}</p></div>
        ) : (
          <>
            <div className="dashboard-section">
              <h2>My Reports</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Type</th><th>Item</th><th>Location</th><th>Date</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {items.length ? (
                      items.map((item) => (
                        <tr key={item.id}>
                          <td><span className={`badge ${item.type}`}>{item.type}</span></td>
                          <td><Link to={`/item/${item.id}`}>{item.title}</Link></td>
                          <td>{item.location}</td>
                          <td>{item.itemDate}</td>
                          <td><span className={`status ${item.status}`}>{statusLabel(item.status)}</span></td>
                          <td>
                            <button className="small-btn danger-text" type="button" onClick={() => deleteItem(item.id)}>
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr><td colSpan="6">You have not created any reports yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="dashboard-section">
              <h2>My Claims</h2>
              <div className="claim-list">
                {claims.length ? (
                  claims.map((claim) => (
                    <div className="claim-card" key={claim.id}>
                      <div className="claim-thumb">
                        {claim.imageUrl ? <img src={claim.imageUrl} alt={claim.itemTitle} /> : <span>No photo</span>}
                      </div>
                      <div className="claim-main">
                        <h3>{claim.itemTitle}</h3>
                        <p className="muted">{claim.location} · {claim.itemDate}</p>
                        <p>{claim.verificationAnswer}</p>
                        {claim.adminNote && (
                          <p className="admin-note"><strong>Admin note:</strong> {claim.adminNote}</p>
                        )}
                      </div>
                      <span className={`status ${claim.status}`}>{claim.status}</span>
                    </div>
                  ))
                ) : (
                  <div className="empty-state"><p>You have not submitted any claims yet.</p></div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
