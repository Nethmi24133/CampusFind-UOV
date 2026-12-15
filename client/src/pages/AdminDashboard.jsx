import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, statusLabel, useLoad } from '../api/client.js';
import { useFlash } from '../context/FlashContext.jsx';

function PendingClaim({ claim, onDecide }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function decide(action) {
    if (
      action === 'approved' &&
      !window.confirm('Approve this ownership claim and authorize the item as returned?')
    ) {
      return;
    }
    setBusy(true);
    await onDecide(claim.id, action, note);
    setBusy(false);
  }

  return (
    <article className="admin-claim-card">
      <div className="admin-item-summary">
        <div className="admin-photo">
          {claim.imageUrl ? <img src={claim.imageUrl} alt={claim.title} /> : <div className="placeholder">No photo</div>}
        </div>
        <div>
          <span className="badge found">FOUND</span>
          <h3>{claim.title}</h3>
          <p>{claim.publicDescription}</p>
          <div className="meta">
            <span>{claim.category}</span>
            <span>{claim.color || 'No color'}</span>
            <span>{claim.location}</span>
            <span>{claim.itemDate}</span>
          </div>
          <p className="muted">Reported by {claim.reporterName}</p>
        </div>
      </div>

      <div className="verification-compare">
        <div className="verify-box private">
          <span>PRIVATE DETAILS FROM FOUND REPORT</span>
          <p>{claim.privateVerification}</p>
        </div>
        <div className="verify-box claimant">
          <span>CLAIMANT'S OWNERSHIP ANSWER</span>
          <p>{claim.verificationAnswer}</p>
          <small>{claim.claimantName} · {claim.claimantStudentId} · {claim.claimantEmail}</small>
        </div>
      </div>

      <form className="admin-decision" onSubmit={(e) => e.preventDefault()}>
        <label>Admin Note (optional)</label>
        <input
          type="text"
          maxLength={500}
          placeholder="Short reason or return note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="decision-actions">
          <button className="btn danger" type="button" disabled={busy} onClick={() => decide('rejected')}>
            Reject Claim
          </button>
          <button className="btn primary" type="button" disabled={busy} onClick={() => decide('approved')}>
            Approve &amp; Authorize Return
          </button>
        </div>
      </form>
    </article>
  );
}

export default function AdminDashboard() {
  const { flash } = useFlash();
  const { loading, error, data, reload } = useLoad(() => api.get('/api/admin/dashboard'), []);

  async function run(promise) {
    try {
      const res = await promise;
      flash(res.message, 'success');
    } catch (err) {
      flash(err.message, 'error');
    }
    reload();
  }

  const decide = (id, action, adminNote) =>
    run(api.patch(`/api/admin/claims/${id}`, { action, adminNote }));

  const markReturned = (itemId) => {
    if (!window.confirm('Has the item actually been handed over to the approved owner?')) return;
    run(api.patch(`/api/admin/items/${itemId}/mark-returned`));
  };

  const removeItem = (itemId) => {
    if (!window.confirm('Remove this report from CampusFind?')) return;
    run(api.delete(`/api/admin/items/${itemId}`));
  };

  if (loading && !data) return <div className="loading">Loading…</div>;
  if (error && !data) {
    return (
      <section className="section">
        <div className="container"><div className="empty-state"><h3>Could not load the dashboard</h3><p>{error.message}</p></div></div>
      </section>
    );
  }

  const { stats, pendingClaims, approvedClaims, recentItems } = data;

  return (
    <section className="section">
      <div className="container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Administrator</span>
            <h1>CampusFind Admin Dashboard</h1>
            <p className="muted">Verify ownership before authorizing any item return.</p>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card"><span>Active Lost</span><strong>{stats.lost}</strong></div>
          <div className="stat-card"><span>Active Found</span><strong>{stats.found}</strong></div>
          <div className="stat-card"><span>Pending Claims</span><strong>{stats.claims}</strong></div>
          <div className="stat-card"><span>Returned</span><strong>{stats.returned}</strong></div>
        </div>

        <div className="dashboard-section">
          <div className="section-heading">
            <div><span className="eyebrow">Verification queue</span><h2>Pending Claims</h2></div>
          </div>
          <div className="admin-claim-list">
            {pendingClaims.length ? (
              pendingClaims.map((c) => <PendingClaim key={c.id} claim={c} onDecide={decide} />)
            ) : (
              <div className="empty-state"><h3>No pending claims</h3><p>New ownership claims will appear here.</p></div>
            )}
          </div>
        </div>

        <div className="dashboard-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Approved claims</span>
              <h2>Ready for Handover</h2>
              <p className="muted">Only mark an item Returned after the approved claimant actually receives it.</p>
            </div>
          </div>
          <div className="claim-list">
            {approvedClaims.length ? (
              approvedClaims.map((c) => (
                <div className="claim-card" key={c.id}>
                  <div className="claim-thumb">
                    {c.imageUrl ? <img src={c.imageUrl} alt={c.title} /> : <span>No photo</span>}
                  </div>
                  <div className="claim-main">
                    <h3>{c.title}</h3>
                    <p className="muted">Approved for {c.claimantName} · {c.claimantStudentId}</p>
                    <p>{c.location} · {c.itemDate}</p>
                  </div>
                  <button className="btn primary" type="button" onClick={() => markReturned(c.itemId)}>
                    Mark as Returned
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-state"><p>No approved items waiting for handover.</p></div>
            )}
          </div>
        </div>

        <div className="dashboard-section">
          <h2>Recent Reports</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Type</th><th>Item</th><th>Reporter</th><th>Location</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {recentItems.length ? (
                  recentItems.map((item) => (
                    <tr key={item.id}>
                      <td><span className={`badge ${item.type}`}>{item.type}</span></td>
                      <td><Link to={`/item/${item.id}`}>{item.title}</Link></td>
                      <td>{item.reporterName}</td>
                      <td>{item.location}</td>
                      <td><span className={`status ${item.status}`}>{statusLabel(item.status)}</span></td>
                      <td>
                        <button className="small-btn danger-text" type="button" onClick={() => removeItem(item.id)}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan="6">No reports yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
