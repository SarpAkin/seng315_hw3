import { LIMITS, TOPICS } from '@pubsub/shared';
import type { Notification, Priority, Topic } from '@pubsub/shared';
import type { SqliteDatabase } from './database';
import type { HistoryRepository } from './historyRepository';

interface NotificationRow {
  id: string;
  topic: Topic;
  author: string;
  title: string;
  body: string;
  priority: Priority;
  published_at: string;
}

export class SqliteHistoryRepository implements HistoryRepository {
  private readonly insertStmt;
  private readonly selectRecentStmt;
  private readonly countByTopicStmt;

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
}
