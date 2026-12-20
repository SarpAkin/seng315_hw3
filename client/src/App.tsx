import { useBroker } from './hooks/useBroker';
import { BrokerStatus } from './components/BrokerStatus';
import { ConnectionBadge } from './components/ConnectionBadge';
import { PublisherPanel } from './components/PublisherPanel';
import { SubscriberPanel } from './components/SubscriberPanel';

export function App() {
  const b = useBroker();
  return (
    <main>
      <header className="app-head">
        <h1>Pub-Sub Notifications</h1>
        <ConnectionBadge status={b.status} clientId={b.clientId} />
      </header>
      <div className="panels">
        <PublisherPanel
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
      <BrokerStatus />
    </main>
  );
}
