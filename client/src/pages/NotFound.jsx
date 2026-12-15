import { Link } from 'react-router-dom';

export default function NotFound({ message = 'Page not found' }) {
  return (
    <section className="section">
      <div className="container not-found">
        <span className="eyebrow">Oops</span>
        <h1>{message}</h1>
        <p className="muted">The page you are looking for does not exist or is no longer available.</p>
        <Link className="btn primary" to="/">Back to Home</Link>
      </div>
    </section>
  );
}
