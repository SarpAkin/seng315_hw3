import type { Notification } from '@pubsub/shared';
import { avatarColor, avatarInitials } from '../lib/uiHelpers';

export function NotificationCard({ notification: n, replay }: { notification: Notification; replay: boolean }) {
  const date = new Date(n.publishedAt);
  const timeLabel = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <article className={`post-card${n.priority === 'urgent' ? ' post-card-urgent' : ''}`}>
      <div className="avatar" style={{ backgroundColor: avatarColor(n.author) }} aria-hidden="true">
        {avatarInitials(n.author)}
      </div>
      <div className="post-content">
        <header className="post-meta">
          <span className="author">@{n.author}</span>
          <span className="sep">·</span>
          <span className={`topic-pill topic-${n.topic}`}>#{n.topic}</span>
          {n.priority === 'urgent' && (
            <span className="urgent-pill">
              <span className="urgent-dot" aria-hidden="true" />
              URGENT
            </span>
          )}
          {replay && <span className="replay-pill">earlier</span>}
          <time dateTime={n.publishedAt} title={date.toLocaleString()}>
            {timeLabel}
          </time>
        </header>
        <h3 className="post-title">{n.title}</h3>
        <p className="post-body">{n.body}</p>
      </div>
    </article>
  );
}
