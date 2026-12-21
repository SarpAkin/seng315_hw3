import { useState } from 'react';
import { LIMITS, PRIORITIES, TOPICS } from '@pubsub/shared';
import type { Priority, PublishInput, ServerMessage, Topic } from '@pubsub/shared';
import type { Status } from '../lib/brokerClient';
import { avatarColor, avatarInitials } from '../lib/uiHelpers';

interface Props {
  username: string;
  status: Status;
  lastAck: Extract<ServerMessage, { type: 'ack' }> | null;
  lastError: Extract<ServerMessage, { type: 'error' }> | null;
  onPublish: (input: PublishInput) => boolean;
  onSendRaw: (text: string) => boolean;
}

export function PublisherPanel({ username, status, lastAck, lastError, onPublish, onSendRaw }: Props) {
  const [topic, setTopic] = useState<Topic>(TOPICS[0]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<Priority>('normal');
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});
  const [raw, setRaw] = useState('');
  const debug = new URLSearchParams(window.location.search).has('debug');
  const open = status === 'open';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    const b = body.trim();
    const next: { title?: string; body?: string } = {};
    if (t.length < 1 || t.length > LIMITS.titleMax) next.title = `Headline must be 1–${LIMITS.titleMax} characters`;
    if (b.length < 1 || b.length > LIMITS.bodyMax) next.body = `Body must be 1–${LIMITS.bodyMax} characters`;
    setErrors(next);
    if (next.title || next.body) return;
    if (onPublish({ topic, author: username, title: t, body: b, priority })) {
      setTitle('');
      setBody('');
      setPriority('normal');
    }
  };

  return (
    <section className="panel composer-panel">
      <div className="panel-head">
        <h2>New Post</h2>
        <span className="posting-as">
          <span className="avatar avatar-xs" style={{ backgroundColor: avatarColor(username) }} aria-hidden="true">
            {avatarInitials(username)}
          </span>
          @{username}
        </span>
      </div>

      <form onSubmit={submit} noValidate className="stack-form">
        <div className="field">
          <span className="field-head">
            <span>Channel</span>
          </span>
          <div className="channel-select-row" role="radiogroup" aria-label="Target channel">
            {TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={topic === t}
                className={`channel-pill-btn topic-${t}${topic === t ? ' active' : ''}`}
                onClick={() => setTopic(t)}
              >
                #{t}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span className="field-head">
            <span>Headline</span>
            <span className={`counter${title.length > LIMITS.titleMax ? ' counter-over' : ''}`}>
              {title.length}/{LIMITS.titleMax}
            </span>
          </span>
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
            }}
            placeholder={`Headline for #${topic}`}
          />
          {errors.title && <span className="field-error">{errors.title}</span>}
        </label>

        <label className="field">
          <span className="field-head">
            <span>Message</span>
            <span className={`counter${body.length > LIMITS.bodyMax ? ' counter-over' : ''}`}>
              {body.length}/{LIMITS.bodyMax}
            </span>
          </span>
          <textarea
            rows={4}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (errors.body) setErrors((prev) => ({ ...prev, body: undefined }));
            }}
            placeholder="Share an update with everyone following this channel…"
          />
          {errors.body && <span className="field-error">{errors.body}</span>}
        </label>

        <div className="composer-footer">
          <div className="priority-toggle" role="radiogroup" aria-label="Post priority">
            {PRIORITIES.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={priority === p}
                className={`priority-btn priority-${p}${priority === p ? ' active' : ''}`}
                onClick={() => setPriority(p)}
              >
                {p === 'urgent' ? 'Urgent' : 'Normal'}
              </button>
            ))}
          </div>

          <button type="submit" className="btn-primary" disabled={!open}>
            Post to #{topic}
          </button>
        </div>
        {!open && <span className="field-error">Waiting for live connection…</span>}
      </form>

      {lastError && (
        <p className="banner banner-error" role="alert">
          <strong>{lastError.code}:</strong> {lastError.message}
        </p>
      )}
      {!lastError && lastAck?.action === 'publish' && (
        <p className="banner banner-ok">
          Delivered to <strong>{lastAck.delivered ?? 0}</strong> live subscriber
          {lastAck.delivered === 1 ? '' : 's'} in <strong>#{lastAck.topic}</strong>
        </p>
      )}

      {debug && (
        <div className="debug">
          <div className="debug-head">
            <h3>Raw WebSocket frame</h3>
            <span className="debug-pill">?debug</span>
          </div>
          <textarea
            rows={3}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder='{"type":"publish","topic":"news","author":"test","title":"Hi","body":"Hello","priority":"normal"}'
          />
          <button type="button" className="btn-secondary" disabled={!open} onClick={() => onSendRaw(raw)}>
            Send raw
          </button>
        </div>
      )}
    </section>
  );
}
