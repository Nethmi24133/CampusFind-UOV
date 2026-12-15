import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFlash } from '../context/FlashContext.jsx';

export default function Register() {
  const { register } = useAuth();
  const { flash } = useFlash();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', studentId: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const data = await register(form);
      flash(data.message, 'success');
      navigate('/login');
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
          <span className="eyebrow">Student account</span>
          <h1>Create your CampusFind account</h1>
          <p className="muted">Use your university details so your reports and claims can be identified correctly.</p>
          <form onSubmit={onSubmit}>
            <label>Full Name *</label>
            <input type="text" required autoComplete="name" value={form.name} onChange={set('name')} />
            <label>Student ID *</label>
            <input type="text" required placeholder="Example: 2024ICTS00" value={form.studentId} onChange={set('studentId')} />
            <label>Email *</label>
            <input type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
            <label>Password *</label>
            <input type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={set('password')} />
            <button className="btn primary full" type="submit" disabled={busy}>
              {busy ? 'Creating account…' : 'Create Account'}
            </button>
          </form>
          <p className="form-note">Already registered? <Link to="/login">Login here</Link>.</p>
        </div>
      </div>
    </section>
  );
}
