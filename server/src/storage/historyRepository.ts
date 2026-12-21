import type { Notification, Topic } from '@pubsub/shared';

export interface PublisherHistoryStats {
  author: string;
  postCount: number;
  topics: Topic[];
  lastPublishedAt: string;
}

export interface HistoryRepository {
  add(notification: Notification): void;
  getByTopic(topic: Topic, limit?: number): Notification[];
  countsByTopic(): Record<Topic, number>;
  publisherStats(): PublisherHistoryStats[];
}
