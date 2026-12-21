import type { Notification, Topic } from '@pubsub/shared';

export interface HistoryRepository {
  add(notification: Notification): void;
  getByTopic(topic: Topic, limit?: number): Notification[];
  countsByTopic(): Record<Topic, number>;
}
