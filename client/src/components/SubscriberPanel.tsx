import { useEffect, useState } from 'react';
import { TOPICS } from '@pubsub/shared';
import type { Topic } from '@pubsub/shared';
import type { FeedItem } from '../hooks/useBroker';
import type { Status } from '../lib/brokerClient';
import { CHANNEL_META } from '../lib/uiHelpers';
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
  const [filterTopic, setFilterTopic] = useState<Topic | 'all'>('all');
  const [urgentOnly, setUrgentOnly] = useState(false);

  useEffect(() => {
    if (filterTopic !== 'all' && !subscriptions.includes(filterTopic)) {
      setFilterTopic('all');
    }
  }, [filterTopic, subscriptions]);

  const visible = notifications.filter((item) => {
    if (!subscriptions.includes(item.notification.topic)) return false;
    if (filterTopic !== 'all' && item.notification.topic !== filterTopic) return false;
    if (urgentOnly && item.notification.priority !== 'urgent') return false;
    return true;
  });

  return (
    <section className="panel feed-panel">
      <div className="panel-head">
        <h2>Joined Channels</h2>
        <span className="muted-pill">
          {subscriptions.length}/{TOPICS.length} joined
        </span>
      </div>

      <div className="topics">
        {TOPICS.map((t) => {
          const joined = subscriptions.includes(t);
          return (
            <label
              key={t}
              className={`channel-chip topic-${t}${joined ? ' selected' : ''}`}
              title={CHANNEL_META[t].tagline}
            >
              <input
                type="checkbox"
                checked={joined}
                disabled={status !== 'open'}
                onChange={(e) => (e.target.checked ? onSubscribe(t) : onUnsubscribe(t))}
              />
              <span className="chip-hash">#</span>
              <span>{t}</span>
            </label>
          );
        })}
      </div>

      <div className="feed-divider" />

      <div className="feed-head">
        <div className="feed-title-group">
          <h3>Channel Feed</h3>
          <span className="count-badge">{visible.length}</span>
        </div>
        <div className="feed-actions">
          <button
            type="button"
            className={`filter-pill${urgentOnly ? ' active-urgent' : ''}`}
            onClick={() => setUrgentOnly((v) => !v)}
          >
            Urgent only
          </button>
          <button type="button" className="btn-ghost" onClick={onClear} disabled={notifications.length === 0}>
            Clear
          </button>
        </div>
      </div>

      <div className="filter-bar" role="tablist" aria-label="Filter feed by channel">
        <button
          type="button"
          role="tab"
          aria-selected={filterTopic === 'all'}
          className={`filter-tab${filterTopic === 'all' ? ' active' : ''}`}
          onClick={() => setFilterTopic('all')}
        >
          All
        </button>
        {TOPICS.filter((t) => subscriptions.includes(t)).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={filterTopic === t}
            className={`filter-tab topic-${t}${filterTopic === t ? ' active' : ''}`}
            onClick={() => setFilterTopic(t)}
          >
            #{t}
          </button>
        ))}
      </div>

      <div className="feed">
        {visible.length === 0 ? (
          <div className="empty-state">
            <p className="empty-title">
              {notifications.length === 0 ? 'Your channel feed is quiet' : 'No posts match this filter'}
            </p>
            <p className="muted">
              {notifications.length === 0
                ? 'Join a channel above or publish a new post to see live notifications.'
                : 'Try switching back to All channels or turning off Urgent only.'}
            </p>
          </div>
        ) : (
          visible.map((i) => <NotificationCard key={i.notification.id} notification={i.notification} replay={i.replay} />)
        )}
      </div>
    </section>
  );
}
