import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, statusLabel, useLoad } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFlash } from '../context/FlashContext.jsx';
import ClaimTimeline from '../components/ClaimTimeline.jsx';
import ItemCard from '../components/ItemCard.jsx';

const CLAIM_LABELS = {
  pending: 'Under review',
  needs_info: 'Details needed',
  approved: 'Approved',
  rejected: 'Rejected',
};

function ClaimCard({ claim, onReply }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitReply(e) {
    e.preventDefault();
    setBusy(true);
    const ok = await onReply(claim.id, reply);
    setBusy(false);
    if (ok) setReply('');
  }

  return (
    <div className="claim-card">
      <div className="claim-thumb">
        {claim.imageUrl ? <img src={claim.imageUrl} alt={claim.itemTitle} /> : <span>No photo</span>}
      </div>

      <div className="claim-main">
        <h3><Link to={`/item/${claim.itemId}`}>{claim.itemTitle}</Link></h3>
        <p className="muted">{claim.location} · {claim.itemDate}</p>
        {claim.verificationQuestion && <p className="muted"><strong>Question:</strong> {claim.verificationQuestion}</p>}
        <p><strong>Your answer:</strong> {claim.verificationAnswer}</p>

        {claim.status === 'needs_info' && (
          <div className="needs-info-box">
            <strong>The administrator needs more details</strong>
            <p>{claim.adminNote}</p>
            <form onSubmit={submitReply}>
              <textarea
                rows="3"
                required
                maxLength={1500}
                placeholder="Write the extra details here…"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              <button className="btn primary" type="submit" disabled={busy}>
                {busy ? 'Sending…' : 'Send details'}
              </button>
            </form>
          </div>
        )}

        {claim.status === 'approved' && claim.handoverCode && (
          <div className="handover-box">
            <span>YOUR HANDOVER CODE</span>
            <strong className="handover-code">{claim.handoverCode}</strong>
            <p>
              Meet the administrator and show this code with your student ID. Do not share it with anyone
              else — the item is only handed over to the person who knows it.
            </p>
          </div>
        )}

        {claim.status === 'approved' && !claim.handoverCode && (
          <p className="admin-note">✔ The item has been handed over. This case is closed.</p>
        )}

        {claim.status === 'rejected' && claim.adminNote && (
          <p className="admin-note"><strong>Admin note:</strong> {claim.adminNote}</p>
        )}
        {claim.status === 'pending' && claim.adminNote && (
          <p className="admin-note"><strong>Admin note:</strong> {claim.adminNote}</p>
        )}

        <details className="timeline-details">
          <summary>Claim history</summary>
          <ClaimTimeline events={claim.events} />
        </details>
      </div>

      <span className={`status ${claim.status}`}>{CLAIM_LABELS[claim.status] || claim.status}</span>
    </div>
  );
}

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

  async function replyToClaim(claimId, message) {
    try {
      const res = await api.post(`/api/me/claims/${claimId}/reply`, { message });
      flash(res.message, 'success');
      reload();
      return true;
    } catch (err) {
      flash(err.message, 'error');
      return false;
    }
  }

  const items = data?.items || [];
  const claims = data?.claims || [];
  const matches = data?.matches || {};
  const lostWithMatches = items.filter((i) => matches[i.id]?.length);

  return (
    <section className="section">
      <div className="container">
        <div className="section-heading dashboard-head">
          <div>
            <span className="eyebrow">Student Dashboard</span>
            <h1>Hello, {user.name}</h1>
            <p className="muted">Manage your reports and follow the verification of claims you submitted.</p>
          </div>
          <div className="dashboard-actions">
            <Link className="btn primary" to="/report/lost">+ Lost Item</Link>
            <Link className="btn secondary" to="/report/found">+ Found Item</Link>
          </div>
        </div>

        {loading && !data ? (
          <div className="loading">Loading…</div>
        ) : error && !data ? (
          <div className="empty-state"><h3>Could not load your dashboard</h3><p>{error.message}</p></div>
        ) : (
          <>
            {lostWithMatches.length > 0 && (
              <div className="dashboard-section match-section">
                <h2>🔎 Possible matches for your lost items</h2>
                <p className="muted">
                  These found reports look similar (same category, place, date or wording). Open one and claim it
                  if it is yours — the administrator will verify ownership.
                </p>
                {lostWithMatches.map((lost) => (
                  <div key={lost.id} className="match-group">
                    <h3>For your lost “{lost.title}”</h3>
                    <div className="card-grid">
                      {matches[lost.id].map((m) => (
                        <div key={m.id} className="match-card">
                          <span className={`match-strength ${m.strength}`}>
                            {m.strength === 'strong' ? 'Strong match' : 'Possible match'}
                          </span>
                          <ItemCard item={m} detailed />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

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
                  claims.map((claim) => <ClaimCard key={claim.id} claim={claim} onReply={replyToClaim} />)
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
