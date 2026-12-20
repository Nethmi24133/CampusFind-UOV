import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useFlash } from '../context/FlashContext.jsx';

const RESEND_SECONDS = 60;
const PASSWORD_MIN = 8;
const STEPS = ['E-mail', 'Verify code', 'New password'];

/**
 * Forgot password, in three steps:
 *   1. enter the account e-mail  -> a 6-digit code is e-mailed
 *   2. enter the code            -> checked by the server
 *   3. choose a new password     -> done, back to the login page
 */
export default function ForgotPassword() {
  const { flash } = useFlash();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0); // seconds until "Resend code" is allowed again
  const [devNote, setDevNote] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function sendCode(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      const data = await api.post('/api/auth/forgot-password', { email: email.trim() });
      setEmail(email.trim().toLowerCase());
      setDevNote(data.devNote || '');
      setCode('');
      setStep(2);
      setCooldown(RESEND_SECONDS);
      flash(data.message, 'success');
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/auth/verify-reset-code', { email, code });
      setStep(3);
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e) {
    e.preventDefault();
    if (password !== confirm) {
      flash('The two passwords do not match.', 'error');
      return;
    }
    setBusy(true);
    try {
      const data = await api.post('/api/auth/reset-password', { email, code, password });
      flash(data.message, 'success');
      navigate('/login');
    } catch (err) {
      flash(err.message, 'error');
      if (/code/i.test(err.message)) setStep(2); // the code expired meanwhile: ask for a new one
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section auth-section">
      <div className="container form-container">
        <div className="form-card">
          <span className="eyebrow">Account recovery</span>
          <h1>Forgot password?</h1>

          <ol className="steps-indicator" aria-label="Progress">
            {STEPS.map((label, index) => (
              <li
                key={label}
                className={step === index + 1 ? 'active' : step > index + 1 ? 'done' : ''}
                aria-current={step === index + 1 ? 'step' : undefined}
              >
                <span>{step > index + 1 ? '✓' : index + 1}</span>
                {label}
              </li>
            ))}
          </ol>

          {step === 1 && (
            <form onSubmit={sendCode}>
              <p className="muted">
                Enter the e-mail address of your CampusFind account. We will send you a 6-digit code.
              </p>
              <label>Email *</label>
              <input
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button className="btn primary full" type="submit" disabled={busy}>
                {busy ? 'Sending…' : 'Send verification code'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={verifyCode}>
              <p className="muted">
                If an account exists for <strong>{email}</strong>, we sent a 6-digit code to it. The code is
                valid for 10 minutes.
              </p>
              {devNote && (
                <div className="info-box">
                  <strong>Development mode</strong>
                  <p>{devNote}</p>
                </div>
              )}
              <label>Verification code *</label>
              <input
                className="code-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={6}
                placeholder="------"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
              <button className="btn primary full" type="submit" disabled={busy || code.length !== 6}>
                {busy ? 'Checking…' : 'Verify code'}
              </button>
              <div className="step-links">
                <button type="button" className="link-btn" onClick={sendCode} disabled={busy || cooldown > 0}>
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
                <button type="button" className="link-btn" onClick={() => setStep(1)}>
                  Use a different e-mail
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={resetPassword}>
              <p className="muted">Code verified. Choose a new password for <strong>{email}</strong>.</p>
              <label>New password *</label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoFocus
                minLength={PASSWORD_MIN}
                maxLength={200}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <small className="field-hint">At least {PASSWORD_MIN} characters.</small>
              <label>Confirm new password *</label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={PASSWORD_MIN}
                maxLength={200}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <label className="check-row">
                <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
                Show passwords
              </label>
              <button className="btn primary full" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Reset password'}
              </button>
            </form>
          )}

          <p className="form-note"><Link to="/login">Back to login</Link></p>
        </div>
      </div>
    </section>
  );
}
