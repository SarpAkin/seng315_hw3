import type { Notification } from '@pubsub/shared';
import { avatarColor, avatarInitials } from '../lib/uiHelpers';

interface Props {
  toasts: Notification[];
  onDismiss: (id: string) => void;
}

export function NotificationToasts({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null;

  return (
    <aside className="toast-stack" aria-live="polite" aria-label="Live channel notifications">
      {toasts.map((n) => (
        <div key={n.id} className={`toast-card${n.priority === 'urgent' ? ' toast-card-urgent' : ''}`}>
          <div className="avatar avatar-sm" style={{ backgroundColor: avatarColor(n.author) }} aria-hidden="true">
            {avatarInitials(n.author)}
          </div>
          <div className="toast-body">
            <div className="toast-top">
              <span className="toast-kicker">
                {n.priority === 'urgent' ? 'URGENT notification' : 'New notification'}
              </span>
              <span className={`topic-pill topic-${n.topic}`}>#{n.topic}</span>
            </div>
            <p className="toast-title">
              <strong>@{n.author}:</strong> {n.title}
            </p>
            <p className="toast-preview">{n.body}</p>
          </div>
          <button
            type="button"
            className="toast-close"
            onClick={() => onDismiss(n.id)}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      ))}
    </aside>
  );
}
