
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFlash } from '../context/FlashContext.jsx';
import { useNotifications } from '../context/NotificationsContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import Logo from './Logo.jsx';

export default function Layout() {
  const { isLoggedIn, isAdmin, logout } = useAuth();
  const { messages, flash, dismiss } = useFlash();
  const { toggleTheme } = useTheme();
  const { unread, refresh } = useNotifications();

  const [menuOpen, setMenuOpen] = useState(false);

  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Close mobile menu and scroll to top on navigation.
  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
    refresh();
  }, [pathname, refresh]);

  // Handle logout
  async function handleLogout(e) {
    e.preventDefault();

    try {
      const data = await logout();
      flash(data.message, 'success');
    } finally {
      navigate('/');
    }
  }

  return (
    <>
      {/* Header */}
      <header className="site-header">
        <div className="container nav-wrap">

          {/* CampusFind Logo */}
          <Link className="brand" to="/" aria-label="CampusFind home">
            <Logo />
          </Link>

          {/* Mobile Actions */}
          <div className="nav-actions-mobile">
            <button
              className="theme-btn"
              type="button"
              onClick={toggleTheme}
              aria-label="Change color theme"
            >
              ◐
            </button>

            <button
              className="menu-btn"
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle navigation"
              aria-expanded={menuOpen}
            >
              ☰
            </button>
          </div>

          {/* Navigation */}
          <nav id="mainNav" className={menuOpen ? 'open' : ''}>

            <NavLink to="/" end>
              Home
            </NavLink>

            <NavLink to="/items">
              Browse
            </NavLink>

            {/* Student Navigation */}
            {isLoggedIn && !isAdmin && (
              <>
                <NavLink to="/report/lost">
                  Report Lost
                </NavLink>

                <NavLink to="/report/found">
                  Report Found
                </NavLink>

                <NavLink to="/dashboard">
                  My Dashboard
                </NavLink>
              </>
            )}

            {/* Admin Navigation */}
            {isLoggedIn && isAdmin && (
              <NavLink to="/admin">
                Admin Dashboard
              </NavLink>
            )}

            {/* Notifications and Password (students and admins) */}
            {isLoggedIn && (
              <>
                <NavLink to="/change-password">
                  Change Password
                </NavLink>

                <NavLink to="/notifications" className="nav-notifications">
                  Notifications
                </NavLink>

                {unread > 0 && (
                  <span
                    className="bell-badge"
                    aria-label={`${unread} unread`}
                  >
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </>
            )}

            {/* Login / Logout */}
            {isLoggedIn ? (
              <a href="/logout" onClick={handleLogout}>
                Logout
              </a>
            ) : (
              <>
                <NavLink to="/login">
                  Login
                </NavLink>

                <NavLink className="nav-cta" to="/register">
                  Register
                </NavLink>
              </>
            )}

            {/* Desktop Theme Button */}
            <button
              className="theme-btn desktop-theme"
              type="button"
              onClick={toggleTheme}
              aria-label="Change color theme"
            >
              ◐
            </button>

          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main>

        {/* Flash Messages */}
        <div className="toast-area" aria-live="polite">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flash ${m.type}`}
              role={m.type === 'error' ? 'alert' : 'status'}
            >
              <span>{m.text}</span>

              <button
                type="button"
                onClick={() => dismiss(m.id)}
                aria-label="Dismiss message"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        {/* Page Content */}
        <Outlet />

      </main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container footer-grid">

          <div>
            <strong>CampusFind</strong>
            <p>Student Lost &amp; Found System</p>
            <p>University of Vavuniya</p>
          </div>

          <div className="footer-right">
            <p>Designed &amp; Developed by Nethmi</p>
            <p>© 2026 CampusFind. All rights reserved.</p>
          </div>

        </div>
      </footer>
    </>
  );
}
