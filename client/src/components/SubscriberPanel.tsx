import { TOPICS } from '@pubsub/shared';
import type { Topic } from '@pubsub/shared';
import type { FeedItem } from '../hooks/useBroker';
import type { Status } from '../lib/brokerClient';
import { NotificationCard } from './NotificationCard';

interface Props {
  status: Status;
  subscriptions: Topic[];
  notifications: FeedItem[];
  onSubscribe: (t: Topic) => void;
  onUnsubscribe: (t: Topic) => void;
  onClear: () => void;
}

export function SubscriberPanel({ status, subscriptions, notifications, onSubscribe, onUnsubscribe, onClear }: Props) {
  return (
    <section className="panel">
      <h2>Subscribe</h2>
      <div className="topics">
        {TOPICS.map((t) => (
          <label key={t}>
            <input
              type="checkbox"
              checked={subscriptions.includes(t)}
              disabled={status !== 'open'}
              onChange={(e) => (e.target.checked ? onSubscribe(t) : onUnsubscribe(t))}
            />
            {t}
          </label>
        ))}
      </div>
      <div className="feed-head">
        <h3>Feed ({notifications.length})</h3>
        <button type="button" onClick={onClear}>
          Clear
        </button>
      </div>
      <div className="feed">
        {notifications.length === 0 && <p className="muted">No notifications yet.</p>}
        {notifications.map((i) => (
          <NotificationCard key={i.notification.id} notification={i.notification} replay={i.replay} />
        ))}
      </div>
    </section>
  );
}
