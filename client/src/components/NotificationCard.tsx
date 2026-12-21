import type { Notification } from '@pubsub/shared';

export function NotificationCard({ notification: n, replay }: { notification: Notification; replay: boolean }) {
  return (
    <article className={`card${n.priority === 'urgent' ? ' card-urgent' : ''}`}>
      <header>
        <span className="author">@{n.author}</span>
        <span className="sep">·</span>
        <span className="tag">#{n.topic}</span>
        {n.priority === 'urgent' && <span className="urgent">URGENT</span>}
        {replay && <span className="earlier">earlier</span>}
        <time>{new Date(n.publishedAt).toLocaleTimeString()}</time>
      </header>
      <h3>{n.title}</h3>
      <p>{n.body}</p>
    </article>
  );
}
