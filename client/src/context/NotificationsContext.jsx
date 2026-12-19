import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const NotificationsContext = createContext({ unread: 0, refresh: () => {}, setUnread: () => {} });

const POLL_MS = 60_000; // one small request a minute keeps Firestore usage low

/** Keeps the unread-notification count for the header badge up to date. */
export function NotificationsProvider({ children }) {
  const { isLoggedIn } = useAuth();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const data = await api.get('/api/notifications/unread-count');
      setUnread(data.unread);
    } catch {
      /* the badge is a convenience - ignore network errors */
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) {
      setUnread(0);
      return undefined;
    }
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, POLL_MS);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [isLoggedIn, refresh]);

  const value = useMemo(() => ({ unread, refresh, setUnread }), [unread, refresh]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
