import type {
  BrokerStats,
  ClientMessage,
  Notification,
  PublishInput,
  ServerMessage,
  Topic,
  UserProfile,
} from '@pubsub/shared';
import type { HistoryRepository } from './storage/historyRepository';
import { MemoryHistoryStore } from './storage/memoryHistoryStore';
import type { UserRepository } from './storage/userRepository';
import { TopicRegistry } from './topicRegistry';

export type Send = (clientId: string, msg: ServerMessage) => void;

export class Broker {
  private readonly clients = new Set<string>();
  private readonly clientUsers = new Map<string, UserProfile>();

  constructor(
    private readonly send: Send,
    private readonly registry = new TopicRegistry(),
    private readonly history: HistoryRepository = new MemoryHistoryStore(),
    private readonly users?: UserRepository,
  ) {}

  connect(clientId: string, user?: UserProfile): void {
    this.clients.add(clientId);
    if (user) this.clientUsers.set(clientId, user);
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

  subscribe(clientId: string, topic: Topic, options: { persist?: boolean } = {}): void {
    this.registry.subscribe(topic, clientId);
    if (options.persist !== false) {
      const user = this.clientUsers.get(clientId);
      if (user && this.users) this.users.addSubscription(user.id, topic);
    }
    console.log(`[subscribe] topic=${topic} client=${clientId}`);
    this.send(clientId, { type: 'ack', action: 'subscribe', topic });
    for (const notification of this.history.getByTopic(topic)) {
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
    const user = this.clientUsers.get(clientId);
    if (user && this.users) this.users.removeSubscription(user.id, topic);
    console.log(`[unsubscribe] topic=${topic} client=${clientId}`);
    this.send(clientId, { type: 'ack', action: 'unsubscribe', topic });
  }

  publish(clientId: string, input: PublishInput): void {
    const user = this.clientUsers.get(clientId);
    const notification: Notification = {
      id: crypto.randomUUID(),
      topic: input.topic,
      author: user ? user.username : input.author.trim(),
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
    console.log(`[publish] topic=${input.topic} author=${notification.author} client=${clientId} delivered=${delivered}`);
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
    this.clientUsers.delete(clientId);
    this.registry.removeClient(clientId);
  }

  stats(): BrokerStats {
    return {
      clients: this.clients.size,
      subscribers: this.registry.counts(),
      stored: this.history.countsByTopic(),
    };
  }
}
