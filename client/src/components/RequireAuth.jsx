import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFlash } from '../context/FlashContext.jsx';

/**
 * Route guard. role="student" -> students only, role="admin" -> administrator only,
 * no role -> any logged-in user.
 * Visitors are sent to /login; the wrong role is sent to their own dashboard.
 */
export default function RequireAuth({ role, children }) {
  const { user, loading } = useAuth();
  const { flash } = useFlash();

  const allowed = !!user && (!role || user.role === role);

  useEffect(() => {
    if (loading || allowed) return;
    if (!user) {
      flash(
        role === 'admin' ? 'Administrator access only.' : 'Please log in with a student account to continue.',
        'error'
      );
    } else if (role === 'admin') {
      flash('Administrator access only.', 'error');
    }
  }, [loading, allowed, user, role, flash]);

  if (loading) return <div className="loading">Loading…</div>;
  if (allowed) return children;
  if (!user) return <Navigate to="/login" replace />;
  // Logged in with the wrong role
  return <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />;
}
