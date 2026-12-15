import { Link } from 'react-router-dom';
import { statusLabel } from '../api/client.js';

function truncate(text, n) {
  return text.length > n ? `${text.slice(0, n)}...` : text;
}

/**
 * Item card used on the home page (compact) and on the browse page (detailed).
 */
export default function ItemCard({ item, detailed = false }) {
  const to = `/item/${item.id}`;
  return (
    <article className={`item-card ${item.status === 'returned' ? 'returned-card' : ''}`}>
      <Link className="image-wrap" to={to}>
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.title} loading="lazy" />
        ) : (
          <div className="placeholder">No photo added</div>
        )}
        <span className={`badge ${item.type}`}>{item.type}</span>
      </Link>

      <div className="item-card-body">
        {detailed ? (
          <div className="status-row">
            <h3>{item.title}</h3>
            <span className={`status ${item.status}`}>{statusLabel(item.status)}</span>
          </div>
        ) : (
          <h3>{item.title}</h3>
        )}

        <p>{truncate(item.publicDescription, detailed ? 110 : 95)}</p>

        <div className="meta">
          <span>{item.category}</span>
          {detailed && <span>{item.color || 'Color not specified'}</span>}
          <span>{item.location}</span>
          {detailed && <span>{item.itemDate}</span>}
        </div>

        <Link className="text-link" to={to}>
          {detailed ? 'View details →' : 'View basic details →'}
        </Link>
      </div>
    </article>
  );
}
