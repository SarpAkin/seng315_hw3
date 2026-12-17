import type { ClientMessage, Notification, PublishInput, ServerMessage, Topic } from '@pubsub/shared';
import { HistoryStore } from './historyStore';
import { TopicRegistry } from './topicRegistry';

export type Send = (clientId: string, msg: ServerMessage) => void;

export class Broker {
  private readonly clients = new Set<string>();

  constructor(
    private readonly send: Send,
    private readonly registry = new TopicRegistry(),
    private readonly history = new HistoryStore(),
  ) {}

  connect(clientId: string): void {
    this.clients.add(clientId);
  }

  handle(clientId: string, msg: ClientMessage): void {
    this.clients.add(clientId);
    switch (msg.type) {
      case 'subscribe':
        return this.subscribe(clientId, msg.topic);
      case 'unsubscribe':
        return this.unsubscribe(clientId, msg.topic);
      case 'publish':
        return this.publish(clientId, msg);
    }
  }

  subscribe(clientId: string, topic: Topic): void {
    this.registry.subscribe(topic, clientId);
    console.log(`[subscribe] topic=${topic} client=${clientId}`);
    this.send(clientId, { type: 'ack', action: 'subscribe', topic });
    for (const notification of this.history.recent(topic)) {
      this.send(clientId, { type: 'notification', notification, replay: true });
    }
  }

  unsubscribe(clientId: string, topic: Topic): void {
    if (!this.registry.unsubscribe(topic, clientId)) {
      this.send(clientId, {
        type: 'error',
        code: 'NOT_SUBSCRIBED',
        message: `Not subscribed to ${topic}`,
      });
      return;
    }
    console.log(`[unsubscribe] topic=${topic} client=${clientId}`);
    this.send(clientId, { type: 'ack', action: 'unsubscribe', topic });
  }

  publish(clientId: string, input: PublishInput): void {
    const notification: Notification = {
      id: crypto.randomUUID(),
      topic: input.topic,
      title: input.title.trim(),
      body: input.body.trim(),
      priority: input.priority,
      publishedAt: new Date().toISOString(),
    };
    this.history.add(notification);
    const subscribers = this.registry.subscribersOf(input.topic);
    for (const id of subscribers) {
      this.send(id, { type: 'notification', notification, replay: false });
    }
    const delivered = subscribers.size;
    console.log(`[publish] topic=${input.topic} client=${clientId} delivered=${delivered}`);
    this.send(clientId, {
      type: 'ack',
      action: 'publish',
      topic: input.topic,
      notificationId: notification.id,
      delivered,
    });
  }

  disconnect(clientId: string): void {
    this.clients.delete(clientId);
    this.registry.removeClient(clientId);
  }

  stats(): { clients: number; subscribers: Record<Topic, number>; stored: Record<Topic, number> } {
    return {
      clients: this.clients.size,
      subscribers: this.registry.counts(),
      stored: this.history.counts(),
    };
  }
}
