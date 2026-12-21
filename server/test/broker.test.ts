import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerMessage } from '@pubsub/shared';
import { Broker } from '../src/broker';

let sent: { to: string; msg: ServerMessage }[];
let broker: Broker;
const pub = (from: string, topic: 'sports' | 'weather' = 'sports', title = 'T', author = 'alice') =>
  broker.publish(from, { topic, author, title, body: 'B', priority: 'normal' });
const to = (id: string) => sent.filter((s) => s.to === id).map((s) => s.msg);

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  sent = [];
  broker = new Broker((to, msg) => sent.push({ to, msg }));
});

describe('Broker', () => {
  it('delivers only to subscribers of the topic and reports the count', () => {
    broker.subscribe('b', 'sports');
    broker.subscribe('c', 'weather');
    pub('a');
    const delivered = to('b').filter((m) => m.type === 'notification');
    expect(delivered).toHaveLength(1);
    expect(delivered[0]).toMatchObject({ notification: { author: 'alice', title: 'T' } });
    expect(to('c').filter((m) => m.type === 'notification')).toHaveLength(0);
    expect(to('a')).toEqual([expect.objectContaining({ type: 'ack', action: 'publish', delivered: 1 })]);
  });

  it('derives author from authenticated user when present', () => {
    broker.connect('a', { id: 'u1', username: 'melih', createdAt: new Date().toISOString() });
    broker.subscribe('b', 'sports');
    pub('a', 'sports', 'Post', 'spoofed');
    const delivered = to('b').filter((m) => m.type === 'notification');
    expect(delivered).toHaveLength(1);
    expect(delivered[0]).toMatchObject({ notification: { author: 'melih' } });
  });

  it('sends nothing to unsubscribed or disconnected clients', () => {
    broker.subscribe('b', 'sports');
    broker.subscribe('c', 'sports');
    broker.unsubscribe('b', 'sports');
    broker.disconnect('c');
    sent = [];
    pub('a');
    expect(to('b')).toEqual([]);
    expect(to('c')).toEqual([]);
  });

  it('errors when unsubscribing from a topic not subscribed', () => {
    broker.unsubscribe('b', 'sports');
    expect(to('b')).toEqual([expect.objectContaining({ type: 'error', code: 'NOT_SUBSCRIBED' })]);
  });

  it('replays history oldest first with replay: true', () => {
    pub('a', 'sports', 'one');
    pub('a', 'sports', 'two');
    sent = [];
    broker.subscribe('b', 'sports');
    const msgs = to('b');
    expect(msgs[0]).toMatchObject({ type: 'ack', action: 'subscribe' });
    const replays = msgs.slice(1);
    expect(replays.map((m) => m.type === 'notification' && [m.notification.title, m.replay])).toEqual([
      ['one', true],
      ['two', true],
    ]);
  });

  it('keeps only the newest 20 per topic', () => {
    for (let i = 0; i < 25; i++) pub('a', 'sports', `n${i}`);
    sent = [];
    broker.subscribe('b', 'sports');
    const titles = to('b').flatMap((m) => (m.type === 'notification' ? [m.notification.title] : []));
    expect(titles).toHaveLength(20);
    expect(titles[0]).toBe('n5');
    expect(titles[19]).toBe('n24');
  });

  it('double subscribe is idempotent and still acks', () => {
    broker.subscribe('b', 'sports');
    broker.subscribe('b', 'sports');
    expect(to('b').filter((m) => m.type === 'ack')).toHaveLength(2);
    sent = [];
    pub('a');
    expect(to('b').filter((m) => m.type === 'notification')).toHaveLength(1);
  });

  it('reports active subscribers and publishers in broker.stats()', () => {
    const now = new Date().toISOString();
    broker.connect('c1', { id: 'u1', username: 'alice', createdAt: now });
    broker.connect('c2', { id: 'u2', username: 'bob', createdAt: now });
    broker.subscribe('c2', 'sports');
    broker.subscribe('c2', 'weather');
    pub('c1', 'sports', 'Kickoff', 'ignored');

    const stats = broker.stats();
    expect(stats.activeSubscribers).toEqual([
      { clientId: 'c2', username: 'bob', topics: ['sports', 'weather'] },
    ]);
    expect(stats.publishers).toEqual([
      expect.objectContaining({ username: 'alice', online: true, postCount: 1, topics: ['sports'] }),
      expect.objectContaining({ username: 'bob', online: true, postCount: 0, topics: [] }),
    ]);

    broker.disconnect('c1');
    const afterDisconnect = broker.stats();
    expect(afterDisconnect.publishers).toEqual([
      expect.objectContaining({ username: 'bob', online: true, postCount: 0 }),
      expect.objectContaining({ username: 'alice', online: false, postCount: 1, topics: ['sports'] }),
    ]);
  });
});
