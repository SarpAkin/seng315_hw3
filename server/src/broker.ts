import { TOPICS } from '@pubsub/shared';
import type {
  ActiveSubscriberInfo,
  BrokerStats,
  ClientMessage,
  Notification,
  PublishInput,
  PublisherInfo,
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
    const activeSubscribers: ActiveSubscriberInfo[] = [];
    for (const clientId of this.clients) {
      const topics = TOPICS.filter((t) => this.registry.subscribersOf(t).has(clientId));
      if (topics.length > 0) {
        activeSubscribers.push({
          clientId,
          username: this.clientUsers.get(clientId)?.username ?? null,
          topics,
        });
      }
    }

    const onlineUsernames = new Set<string>();
    for (const user of this.clientUsers.values()) {
      onlineUsernames.add(user.username);
    }

    const publisherMap = new Map<string, PublisherInfo>();
    for (const username of onlineUsernames) {
      publisherMap.set(username, {
        username,
        online: true,
        postCount: 0,
        topics: [],
        lastPublishedAt: null,
      });
    }

    for (const entry of this.history.publisherStats()) {
      const existing = publisherMap.get(entry.author);
      if (existing) {
        existing.postCount = entry.postCount;
        existing.topics = entry.topics;
        existing.lastPublishedAt = entry.lastPublishedAt;
      } else {
        publisherMap.set(entry.author, {
          username: entry.author,
          online: onlineUsernames.has(entry.author),
          postCount: entry.postCount,
          topics: entry.topics,
          lastPublishedAt: entry.lastPublishedAt,
        });
      }
    }

    const publishers = [...publisherMap.values()].sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      if (b.postCount !== a.postCount) return b.postCount - a.postCount;
      return a.username.localeCompare(b.username);
    });

    return {
      clients: this.clients.size,
      subscribers: this.registry.counts(),
      stored: this.history.countsByTopic(),
      activeSubscribers,
      publishers,
    };
  }
}
