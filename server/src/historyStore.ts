import { LIMITS, TOPICS } from '@pubsub/shared';
import type { Notification, Topic } from '@pubsub/shared';

export class HistoryStore {
  private readonly items = new Map<Topic, Notification[]>(TOPICS.map((t) => [t, []]));

  constructor(private readonly maxPerTopic: number = LIMITS.historyPerTopic) {}

  add(n: Notification): void {
    const list = this.items.get(n.topic)!;
    list.push(n);
    if (list.length > this.maxPerTopic) list.splice(0, list.length - this.maxPerTopic);
  }

  recent(topic: Topic): Notification[] {
    return [...this.items.get(topic)!];
  }

  counts(): Record<Topic, number> {
    return Object.fromEntries(TOPICS.map((t) => [t, this.items.get(t)!.length])) as Record<Topic, number>;
  }
}
