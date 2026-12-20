import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFlash } from '../context/FlashContext.jsx';

export default function Login() {
  const { login } = useAuth();
  const { flash } = useFlash();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const data = await login(email, password);
      flash(data.message, 'success');
      navigate(data.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section auth-section">
      <div className="container form-container">
        <div className="form-card">
          <span className="eyebrow">CampusFind access</span>
          <h1>Login</h1>
          <p className="muted">Students and the administrator use the same secure login page.</p>
          <form onSubmit={onSubmit}>
            <label>Email *</label>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <label>Password *</label>
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="form-note forgot-link"><Link to="/forgot-password">Forgot password?</Link></p>
            <button className="btn primary full" type="submit" disabled={busy}>
              {busy ? 'Logging in…' : 'Login'}
            </button>
          </form>
          <p className="form-note">New student? <Link to="/register">Create an account</Link>.</p>
        </div>
      </div>
    </section>
  );
}
