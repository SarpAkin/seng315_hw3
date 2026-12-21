import { useEffect, useState } from 'react';
import type { AuthResponse, Topic, UserProfile } from '@pubsub/shared';
import { AuthPanel } from './components/AuthPanel';
import { BrokerStatus } from './components/BrokerStatus';
import { ConnectionBadge } from './components/ConnectionBadge';
import { PublisherPanel } from './components/PublisherPanel';
import { SubscriberPanel } from './components/SubscriberPanel';
import { TOKEN_STORAGE_KEY } from './config';
import { useBroker } from './hooks/useBroker';
import { fetchMe } from './lib/authClient';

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
    <main>
      <header className="app-head">
        <h1>Pub-Sub Channels</h1>
        {user && (
          <div className="user-bar">
            <span className="user-handle">@{user.username}</span>
            <ConnectionBadge status={b.status} clientId={b.clientId} />
            <button type="button" className="btn-secondary" onClick={handleLogout}>
              Log out / Switch user
            </button>
          </div>
        )}
      </header>

      {restoring ? (
        <section className="panel auth-panel">
          <p className="muted">Restoring your session…</p>
        </section>
      ) : !user ? (
        <AuthPanel onAuthenticated={handleAuthenticated} />
      ) : (
        <div className="panels">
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
  );
}
