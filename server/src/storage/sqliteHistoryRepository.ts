import { LIMITS, TOPICS } from '@pubsub/shared';
import type { Notification, Priority, Topic } from '@pubsub/shared';
import type { SqliteDatabase } from './database';
import type { HistoryRepository, PublisherHistoryStats } from './historyRepository';

interface NotificationRow {
  id: string;
  topic: Topic;
  author: string;
  title: string;
  body: string;
  priority: Priority;
  published_at: string;
}

interface PublisherTopicRow {
  author: string;
  topic: Topic;
  count: number;
  last_published_at: string;
}

export class SqliteHistoryRepository implements HistoryRepository {
  private readonly insertStmt;
  private readonly selectRecentStmt;
  private readonly countByTopicStmt;
  private readonly publisherStatsStmt;

  constructor(
    db: SqliteDatabase,
    private readonly maxPerTopic: number = LIMITS.historyPerTopic,
  ) {
    this.insertStmt = db.prepare(`
      INSERT INTO notifications (id, topic, author, title, body, priority, published_at)
      VALUES (@id, @topic, @author, @title, @body, @priority, @publishedAt)
    `);

    this.selectRecentStmt = db.prepare(`
      SELECT id, topic, author, title, body, priority, published_at
      FROM (
        SELECT rowid, id, topic, author, title, body, priority, published_at
        FROM notifications
        WHERE topic = ?
        ORDER BY rowid DESC
        LIMIT ?
      )
      ORDER BY rowid ASC
    `);

    this.countByTopicStmt = db.prepare(`
      SELECT topic, COUNT(*) AS count
      FROM notifications
      GROUP BY topic
    `);

    this.publisherStatsStmt = db.prepare(`
      SELECT author, topic, COUNT(*) AS count, MAX(published_at) AS last_published_at
      FROM notifications
      GROUP BY author, topic
    `);
  }

  add(notification: Notification): void {
    this.insertStmt.run(notification);
  }

  getByTopic(topic: Topic, limit: number = this.maxPerTopic): Notification[] {
    const rows = this.selectRecentStmt.all(topic, limit) as NotificationRow[];
    return rows.map((row) => ({
      id: row.id,
      topic: row.topic,
      author: row.author,
      title: row.title,
      body: row.body,
      priority: row.priority,
      publishedAt: row.published_at,
    }));
  }

  countsByTopic(): Record<Topic, number> {
    const counts = Object.fromEntries(TOPICS.map((t) => [t, 0])) as Record<Topic, number>;
    const rows = this.countByTopicStmt.all() as { topic: Topic; count: number }[];
    for (const row of rows) {
      if (row.topic in counts) counts[row.topic] = row.count;
    }
    return counts;
  }

  publisherStats(): PublisherHistoryStats[] {
    const rows = this.publisherStatsStmt.all() as PublisherTopicRow[];
    const byAuthor = new Map<string, { postCount: number; topics: Set<Topic>; lastPublishedAt: string }>();

    for (const row of rows) {
      const cur = byAuthor.get(row.author);
      if (!cur) {
        byAuthor.set(row.author, {
          postCount: row.count,
          topics: new Set([row.topic]),
          lastPublishedAt: row.last_published_at,
        });
      } else {
        cur.postCount += row.count;
        cur.topics.add(row.topic);
        if (row.last_published_at > cur.lastPublishedAt) cur.lastPublishedAt = row.last_published_at;
      }
    }

    return [...byAuthor.entries()].map(([author, data]) => ({
      author,
      postCount: data.postCount,
      topics: TOPICS.filter((t) => data.topics.has(t)),
      lastPublishedAt: data.lastPublishedAt,
    }));
  }
}
