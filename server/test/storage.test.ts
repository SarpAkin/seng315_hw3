import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Notification } from '@pubsub/shared';
import { createDatabase, type SqliteDatabase } from '../src/storage/database';
import { SqliteHistoryRepository } from '../src/storage/sqliteHistoryRepository';
import { DuplicateUsernameError, UserRepository } from '../src/storage/userRepository';

let db: SqliteDatabase;

beforeEach(() => {
  db = createDatabase(':memory:');
});

afterEach(() => {
  db.close();
});

describe('UserRepository', () => {
  it('registers users, hashes passwords, and rejects duplicates', () => {
    const repo = new UserRepository(db);
    const created = repo.createUser('alice', 'supersecret', ['news', 'tech']);

    expect(created.username).toBe('alice');
    expect(created.id).toBeTruthy();
    expect(repo.findById(created.id)).toEqual(created);
    expect(repo.findByUsername('alice')).toEqual(created);

    expect(() => repo.createUser('alice', 'anotherpass', [])).toThrow(DuplicateUsernameError);
  });

  it('verifies valid credentials and rejects invalid ones', () => {
    const repo = new UserRepository(db);
    const created = repo.createUser('bob', 'password123', []);

    expect(repo.verifyCredentials('bob', 'password123')).toEqual(created);
    expect(repo.verifyCredentials('bob', 'wrongpass')).toBeNull();
    expect(repo.verifyCredentials('nobody', 'password123')).toBeNull();
  });

  it('persists initial and updated channel subscriptions', () => {
    const repo = new UserRepository(db);
    const user = repo.createUser('carol', 'secret123', ['sports', 'alerts']);

    expect(repo.getSubscriptions(user.id)).toEqual(['sports', 'alerts']);

    repo.addSubscription(user.id, 'news');
    repo.addSubscription(user.id, 'news'); // idempotent
    expect(repo.getSubscriptions(user.id)).toEqual(['news', 'sports', 'alerts']);

    repo.removeSubscription(user.id, 'sports');
    expect(repo.getSubscriptions(user.id)).toEqual(['news', 'alerts']);

    repo.setSubscriptions(user.id, ['weather', 'tech']);
    expect(repo.getSubscriptions(user.id)).toEqual(['weather', 'tech']);
  });
});

describe('SqliteHistoryRepository', () => {
  const makeNotification = (i: number, topic: Notification['topic'] = 'sports'): Notification => ({
    id: `id-${topic}-${i}`,
    topic,
    author: 'alice',
    title: `Post ${i}`,
    body: `Body ${i}`,
    priority: i % 2 === 0 ? 'normal' : 'urgent',
    publishedAt: new Date(1_700_000_000_000 + i * 1000).toISOString(),
  });

  it('returns the newest maxPerTopic notifications in oldest-first order', () => {
    const repo = new SqliteHistoryRepository(db, 20);
    for (let i = 0; i < 25; i++) {
      repo.add(makeNotification(i, 'sports'));
    }

    const recent = repo.getByTopic('sports');
    expect(recent).toHaveLength(20);
    expect(recent[0].title).toBe('Post 5');
    expect(recent[19].title).toBe('Post 24');
    expect(recent[0].author).toBe('alice');
  });

  it('reports stored notification counts per topic', () => {
    const repo = new SqliteHistoryRepository(db, 20);
    repo.add(makeNotification(1, 'news'));
    repo.add(makeNotification(2, 'news'));
    repo.add(makeNotification(3, 'tech'));

    expect(repo.countsByTopic()).toEqual({
      news: 2,
      sports: 0,
      weather: 0,
      tech: 1,
      alerts: 0,
    });

    expect(repo.publisherStats()).toEqual([
      expect.objectContaining({
        author: 'alice',
        postCount: 3,
        topics: ['news', 'tech'],
      }),
    ]);
  });
});
