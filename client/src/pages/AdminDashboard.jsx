import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, statusLabel, useLoad } from '../api/client.js';
import { useFlash } from '../context/FlashContext.jsx';
import ClaimTimeline from '../components/ClaimTimeline.jsx';

function MatchHint({ hint }) {
  if (!hint) return null;
  const label = { strong: 'Strong match', partial: 'Partial match', weak: 'Weak match' }[hint.level];
  return (
    <div className={`match-hint ${hint.level}`}>
      <strong>Match hint: {label}</strong>
      <span>
        {hint.matched.length} of {hint.total} key words from the private details also appear in the claimant's
        answer ({hint.percent}%)
        {hint.matched.length > 0 && <>: <em>{hint.matched.join(', ')}</em></>}
      </span>
      <small>Advisory only — read both answers and decide yourself.</small>
    </div>
  );
}

function PendingClaim({ claim, onDecide }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const waiting = claim.status === 'needs_info';

  async function decide(action) {
    if (action === 'needs_info' && !note.trim()) {
      window.alert('Write what extra information the claimant should provide in the Admin Note box first.');
      return;
    }
    if (action === 'approved' && !window.confirm('Approve this ownership claim and authorize the item as returned?')) {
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
          {waiting && <span className="status needs_info waiting-chip">Waiting for claimant's reply</span>}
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

      {claim.verificationQuestion && (
        <div className="question-box">
          <span>VERIFICATION QUESTION ASKED TO CLAIMANTS</span>
          <strong>{claim.verificationQuestion}</strong>
        </div>
      )}

      <div className="verification-compare">
        <div className="verify-box private">
          <span>CORRECT ANSWER / PRIVATE DETAILS FROM FOUND REPORT</span>
          <p>{claim.privateVerification}</p>
        </div>
        <div className="verify-box claimant">
          <span>CLAIMANT'S ANSWER</span>
          <p>{claim.verificationAnswer}</p>
          <small>{claim.claimantName} · {claim.claimantStudentId} · {claim.claimantEmail}</small>
        </div>
      </div>

      <MatchHint hint={claim.hint} />

      <details className="timeline-details" open={claim.events.length > 1}>
        <summary>Claim history</summary>
        <ClaimTimeline events={claim.events} />
      </details>

      <form className="admin-decision" onSubmit={(e) => e.preventDefault()}>
        <label>Admin Note (required when asking for more details)</label>
        <input
          type="text"
          maxLength={500}
          placeholder="Short reason, return note, or the question you want the claimant to answer"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="decision-actions">
          <button className="btn danger" type="button" disabled={busy} onClick={() => decide('rejected')}>
            Reject Claim
          </button>
          <button className="btn secondary" type="button" disabled={busy || waiting} onClick={() => decide('needs_info')}>
            Ask for More Details
          </button>
          <button className="btn primary" type="button" disabled={busy} onClick={() => decide('approved')}>
            Approve &amp; Authorize Return
          </button>
        </div>
      </form>
    </article>
  );
}

function ApprovedClaim({ claim, onReturned }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    await onReturned(claim.itemId, code);
    setBusy(false);
  }

  return (
    <div className="claim-card approved-claim">
      <div className="claim-thumb">
        {claim.imageUrl ? <img src={claim.imageUrl} alt={claim.title} /> : <span>No photo</span>}
      </div>
      <div className="claim-main">
        <h3>{claim.title}</h3>
        <p className="muted">Approved for {claim.claimantName} · {claim.claimantStudentId}</p>
        <p>{claim.location} · {claim.itemDate}</p>
      </div>
      <form className="handover-form" onSubmit={submit}>
        <label>Handover code from the claimant</label>
        <div className="handover-row">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            placeholder="6 digits"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <button className="btn primary" type="submit" disabled={busy || code.length !== 6}>
            Confirm Handover
          </button>
        </div>
      </form>
    </div>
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

  const markReturned = (itemId, code) => {
    if (!window.confirm('Confirm that the item is being handed over to the approved owner now?')) return Promise.resolve();
    return run(api.patch(`/api/admin/items/${itemId}/mark-returned`, { code }));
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
          <div className="stat-card">
            <span>Open Claims</span><strong>{stats.claims}</strong>
            {stats.waitingForClaimant > 0 && <small>{stats.waitingForClaimant} waiting for claimant</small>}
          </div>
          <div className="stat-card">
            <span>Returned</span><strong>{stats.returned}</strong>
            <small>{stats.returnRate}% of found items returned</small>
          </div>
        </div>

        <div className="dashboard-section">
          <div className="section-heading">
            <div><span className="eyebrow">Verification queue</span><h2>Claims to Review</h2></div>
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
              <p className="muted">The claimant sees a 6-digit code on their dashboard. Ask for it at handover — the item can only be marked Returned with the correct code.</p>
            </div>
          </div>
          <div className="claim-list">
            {approvedClaims.length ? (
              approvedClaims.map((c) => <ApprovedClaim key={c.id} claim={c} onReturned={markReturned} />)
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
