import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, statusLabel, useLoad } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFlash } from '../context/FlashContext.jsx';
import NotFound from './NotFound.jsx';

export default function ItemDetail() {
  const { id } = useParams();
  const { isLoggedIn, isAdmin } = useAuth();
  const { flash } = useFlash();
  const navigate = useNavigate();
  const { loading, error, data } = useLoad(() => api.get(`/api/items/${id}`), [id]);

  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <div className="loading">Loading…</div>;
  if (error?.status === 404) return <NotFound message="Item not found" />;
  if (error) return <NotFound message={error.message} />;

  const { item, isOwner, hasClaimed } = data;

  async function submitClaim(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post(`/api/items/${item.id}/claim`, { verificationAnswer: answer });
      flash(res.message, 'success');
      navigate('/dashboard');
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function renderBottom() {
    if (item.type === 'found' && ['open', 'claim_pending'].includes(item.status)) {
      if (isLoggedIn && !isAdmin && !isOwner) {
        if (hasClaimed) {
          return (
            <div className="claim-box">
              <strong>Claim submitted.</strong>
              <p>The administrator will verify your details. Track it on your <Link to="/dashboard">dashboard</Link>.</p>
            </div>
          );
        }
        return (
          <div className="claim-box">
            <span className="eyebrow">Ownership verification</span>
            <h3>Could this be your item?</h3>
            <p>
              Do not repeat the public details. Answer the finder's question with something only the real
              owner would know. The administrator compares your answer with the hidden verification
              details, and may ask you for more information.
            </p>
            {item.verificationQuestion && (
              <div className="question-box">
                <span>QUESTION FROM THE FINDER</span>
                <strong>{item.verificationQuestion}</strong>
              </div>
            )}
            <form onSubmit={submitClaim}>
              <label>{item.verificationQuestion ? 'Your answer *' : 'Private ownership details *'}</label>
              <textarea
                rows="5"
                required
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Be specific: contents, hidden marks, partial ID information or another unique detail."
              />
              <button className="btn primary" type="submit" disabled={busy}>
                {busy ? 'Submitting…' : 'Submit Claim for Admin Review'}
              </button>
            </form>
          </div>
        );
      }
      if (!isLoggedIn) {
        return (
          <div className="claim-box">
            <p><Link to="/login">Login</Link> to submit an ownership claim.</p>
          </div>
        );
      }
      return null;
    }
    if (item.type === 'found' && item.status === 'return_authorized') {
      return (
        <div className="claim-box">
          <strong>Claim approved.</strong>
          <p>This item is awaiting verified handover. New claims are closed.</p>
        </div>
      );
    }
    if (item.type === 'found' && item.status === 'returned') {
      return <div className="returned-message">This item has been verified and returned.</div>;
    }
    if (item.type === 'lost') {
      return (
        <div className="info-box">
          <strong>This is a lost-item report.</strong>
          <p>
            If you find a matching item, compare the photo/basic details and use the report information to
            help reconnect it through CampusFind.
          </p>
        </div>
      );
    }
    return null;
  }

  return (
    <section className="section">
      <div className="container">
        <div className="detail-grid">
          <div className="detail-image">
            {item.imageUrl ? (
              <img src={item.imageUrl} alt={item.title} />
            ) : (
              <div className="placeholder large">No photo added</div>
            )}
          </div>

          <div className="detail-card">
            <div className="status-row">
              <span className={`badge ${item.type}`}>{item.type}</span>
              <span className={`status ${item.status}`}>{statusLabel(item.status)}</span>
            </div>
            <h1>{item.title}</h1>
            <p className="detail-description">{item.publicDescription}</p>
            <div className="detail-list">
              <div><span>Category</span><strong>{item.category}</strong></div>
              <div><span>General color</span><strong>{item.color || 'Not specified'}</strong></div>
              <div><span>Campus location</span><strong>{item.location}</strong></div>
              <div><span>Date</span><strong>{item.itemDate}</strong></div>
            </div>
            {renderBottom()}
          </div>
        </div>
      </div>
    </section>
  );
}
