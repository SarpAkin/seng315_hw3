import { LIMITS, TOPICS } from '@pubsub/shared';
import type { Notification, Topic } from '@pubsub/shared';
import type { HistoryRepository, PublisherHistoryStats } from './historyRepository';

export class MemoryHistoryStore implements HistoryRepository {
  private readonly items = new Map<Topic, Notification[]>(TOPICS.map((t) => [t, []]));

  constructor(private readonly maxPerTopic: number = LIMITS.historyPerTopic) {}

  add(notification: Notification): void {
    const list = this.items.get(notification.topic)!;
    list.push(notification);
    if (list.length > this.maxPerTopic) list.splice(0, list.length - this.maxPerTopic);
  }

  getByTopic(topic: Topic, limit: number = this.maxPerTopic): Notification[] {
    const list = this.items.get(topic)!;
    if (limit >= list.length) return [...list];
    return list.slice(list.length - limit);
  }

  countsByTopic(): Record<Topic, number> {
    return Object.fromEntries(TOPICS.map((t) => [t, this.items.get(t)!.length])) as Record<Topic, number>;
  }

  publisherStats(): PublisherHistoryStats[] {
    const byAuthor = new Map<string, { postCount: number; topics: Set<Topic>; lastPublishedAt: string }>();
    for (const topic of TOPICS) {
      for (const n of this.items.get(topic)!) {
        const cur = byAuthor.get(n.author);
        if (!cur) {
          byAuthor.set(n.author, { postCount: 1, topics: new Set([topic]), lastPublishedAt: n.publishedAt });
        } else {
          cur.postCount++;
          cur.topics.add(topic);
          if (n.publishedAt > cur.lastPublishedAt) cur.lastPublishedAt = n.publishedAt;
        }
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
