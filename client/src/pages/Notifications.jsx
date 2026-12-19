import { useNavigate } from 'react-router-dom';
import { api, useLoad } from '../api/client.js';
import { useFlash } from '../context/FlashContext.jsx';
import { useNotifications } from '../context/NotificationsContext.jsx';

const ICONS = {
  claim_submitted: '📝',
  claim_on_your_item: '📝',
  claim_reply: '💬',
  info_requested: '❓',
  claim_approved: '✅',
  claim_approved_finder: '✅',
  claim_rejected: '⛔',
  item_returned: '🎉',
  item_returned_finder: '🎉',
  possible_match: '🔎',
};

const when = (iso) => (iso ? new Date(iso).toLocaleString() : '');

export default function Notifications() {
  const { loading, error, data, reload } = useLoad(() => api.get('/api/notifications'), []);
  const { flash } = useFlash();
  const { refresh, setUnread } = useNotifications();
  const navigate = useNavigate();

  const list = data?.notifications || [];

  async function open(n) {
    try {
      if (!n.read) await api.post(`/api/notifications/${n.id}/read`);
      refresh();
    } catch {
      /* opening the link matters more than the read mark */
    }
    if (n.link) navigate(n.link);
    else reload();
  }

  async function readAll() {
    try {
      await api.post('/api/notifications/read-all');
      setUnread(0);
      reload();
    } catch (err) {
      flash(err.message, 'error');
    }
  }

  return (
    <section className="section">
      <div className="container">
        <div className="section-heading dashboard-head">
          <div>
            <span className="eyebrow">Stay informed</span>
            <h1>Notifications</h1>
            <p className="muted">Claim decisions, requests for details and possible matches for your lost items.</p>
          </div>
          <div className="dashboard-actions">
            <button className="btn secondary" type="button" onClick={readAll} disabled={!data?.unread}>
              Mark all as read
            </button>
          </div>
        </div>

        {loading && !data ? (
          <div className="loading">Loading…</div>
        ) : error ? (
          <div className="empty-state"><h3>Could not load notifications</h3><p>{error.message}</p></div>
        ) : list.length === 0 ? (
          <div className="empty-state"><h3>No notifications yet</h3><p>Updates about your reports and claims will appear here.</p></div>
        ) : (
          <ul className="notification-list">
            {list.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  className={`notification ${n.read ? 'read' : 'unread'}`}
                  onClick={() => open(n)}
                >
                  <span className="notification-icon" aria-hidden="true">{ICONS[n.type] || '🔔'}</span>
                  <span className="notification-body">
                    <strong>{n.title}</strong>
                    <span>{n.message}</span>
                    <small className="muted">{when(n.createdAt)}</small>
                  </span>
                  {!n.read && <span className="unread-dot" aria-label="Unread" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
