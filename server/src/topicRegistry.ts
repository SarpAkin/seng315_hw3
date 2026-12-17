import { TOPICS } from '@pubsub/shared';
import type { Topic } from '@pubsub/shared';

export class TopicRegistry {
  private readonly subs = new Map<Topic, Set<string>>(TOPICS.map((t) => [t, new Set<string>()]));

  subscribe(topic: Topic, clientId: string): void {
    this.subs.get(topic)!.add(clientId);
  }

  unsubscribe(topic: Topic, clientId: string): boolean {
    return this.subs.get(topic)!.delete(clientId);
  }

  subscribersOf(topic: Topic): ReadonlySet<string> {
    return this.subs.get(topic)!;
  }

  removeClient(clientId: string): void {
    for (const set of this.subs.values()) set.delete(clientId);
  }

  counts(): Record<Topic, number> {
    return Object.fromEntries(TOPICS.map((t) => [t, this.subs.get(t)!.size])) as Record<Topic, number>;
  }
}
