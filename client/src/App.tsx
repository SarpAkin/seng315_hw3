import { useEffect, useState } from 'react';
import type { AuthResponse, Topic, UserProfile } from '@pubsub/shared';
import { AuthPanel } from './components/AuthPanel';
import { BrokerStatus } from './components/BrokerStatus';
import { ConnectionBadge } from './components/ConnectionBadge';
import { NotificationToasts } from './components/NotificationToasts';
import { PublisherPanel } from './components/PublisherPanel';
import { SubscriberPanel } from './components/SubscriberPanel';
import { TOKEN_STORAGE_KEY } from './config';
import { useBroker } from './hooks/useBroker';
import { fetchMe } from './lib/authClient';
import { avatarColor, avatarInitials } from './lib/uiHelpers';

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState<UserProfile | null>(null);
  const [initialSubs, setInitialSubs] = useState<Topic[]>([]);
  const [restoring, setRestoring] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  useEffect(() => {
    if (!token) {
      setRestoring(false);
      return;
    }
    if (user) {
      setRestoring(false);
      return;
    }

    let cancelled = false;
    setRestoring(true);
    void fetchMe(token)
      .then((me) => {
        if (cancelled) return;
        setUser(me.user);
        setInitialSubs(me.subscriptions);
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setUser(null);
        setInitialSubs([]);
      })
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, user]);

  const activeToken = user ? token : null;
  const b = useBroker(activeToken, initialSubs);

  const handleAuthenticated = (auth: AuthResponse) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, auth.token);
    setUser(auth.user);
    setInitialSubs(auth.subscriptions);
    setToken(auth.token);
  };

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setInitialSubs([]);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M5 18c0-3.9 3.1-7 7-7s7 3.1 7 7M8.5 18a3.5 3.5 0 0 1 7 0" strokeLinecap="round" />
                <circle cx="12" cy="18" r="1.5" fill="currentColor" />
              </svg>
            </span>
            <div>
              <h1>Pub-Sub Channels</h1>
              <span className="brand-sub">Real-time channel stream</span>
            </div>
          </div>

          {user && (
            <div className="user-bar">
              <ConnectionBadge status={b.status} clientId={b.clientId} />
              <span className="user-handle">
                <span className="avatar avatar-xs" style={{ backgroundColor: avatarColor(user.username) }} aria-hidden="true">
                  {avatarInitials(user.username)}
                </span>
                @{user.username}
              </span>
              <button type="button" className="btn-secondary" onClick={handleLogout}>
                Log out / Switch user
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="app-main">
        {user && <NotificationToasts toasts={b.toasts} onDismiss={b.dismissToast} />}
        {restoring ? (
          <section className="panel auth-panel">
            <p className="muted">Restoring your session…</p>
          </section>
        ) : !user ? (
          <AuthPanel onAuthenticated={handleAuthenticated} />
        ) : (
          <div className="workspace-grid">
            <PublisherPanel
              username={user.username}
              status={b.status}
              lastAck={b.lastAck}
              lastError={b.lastError}
              onPublish={b.publish}
              onSendRaw={b.sendRaw}
            />
            <SubscriberPanel
              status={b.status}
              subscriptions={b.subscriptions}
              notifications={b.notifications}
              onSubscribe={b.subscribe}
              onUnsubscribe={b.unsubscribe}
              onClear={b.clearNotifications}
            />
          </div>
        )}

        <BrokerStatus />
      </main>
    </div>
  );
}
