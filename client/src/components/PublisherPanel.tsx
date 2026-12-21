import { useState } from 'react';
import { LIMITS, PRIORITIES, TOPICS } from '@pubsub/shared';
import type { Priority, PublishInput, ServerMessage, Topic } from '@pubsub/shared';
import type { Status } from '../lib/brokerClient';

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
    if (t.length < 1 || t.length > LIMITS.titleMax) next.title = `Title must be 1-${LIMITS.titleMax} characters`;
    if (b.length < 1 || b.length > LIMITS.bodyMax) next.body = `Body must be 1-${LIMITS.bodyMax} characters`;
    setErrors(next);
    if (next.title || next.body) return;
    if (onPublish({ topic, author: username, title: t, body: b, priority })) {
      setTitle('');
      setBody('');
    }
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>New Post</h2>
        <span className="posting-as">as @{username}</span>
      </div>
      <form onSubmit={submit} noValidate>
        <label>
          Channel
          <select value={topic} onChange={(e) => setTopic(e.target.value as Topic)}>
            {TOPICS.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Headline <span className="counter">{title.length}/{LIMITS.titleMax}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Give your post a title" />
          {errors.title && <span className="field-error">{errors.title}</span>}
        </label>
        <label>
          Post body <span className="counter">{body.length}/{LIMITS.bodyMax}</span>
          <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share an update with this channel…" />
          {errors.body && <span className="field-error">{errors.body}</span>}
        </label>
        <label>
          Priority
          <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={!open}>
          Post to #{topic}
        </button>
        {!open && <span className="field-error"> Not connected</span>}
      </form>

      {lastError && (
        <p className="banner banner-error">
          {lastError.code}: {lastError.message}
        </p>
      )}
      {!lastError && lastAck?.action === 'publish' && (
        <p className="banner banner-ok">
          Post delivered to {lastAck.delivered ?? 0} live subscriber{lastAck.delivered === 1 ? '' : 's'}
        </p>
      )}

      {debug && (
        <div className="debug">
          <h3>Send raw message</h3>
          <textarea rows={3} value={raw} onChange={(e) => setRaw(e.target.value)} />
          <button type="button" disabled={!open} onClick={() => onSendRaw(raw)}>
            Send raw
          </button>
        </div>
      )}
    </section>
  );
}
