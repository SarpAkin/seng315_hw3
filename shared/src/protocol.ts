export const TOPICS = ['news', 'sports', 'weather', 'tech', 'alerts'] as const;
export type Topic = (typeof TOPICS)[number];

export const PRIORITIES = ['normal', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const LIMITS = {
  titleMax: 80,
  bodyMax: 500,
  messageBytesMax: 4096,
  historyPerTopic: 20,
  usernameMax: 24,
  passwordMin: 6,
} as const;

export interface Notification {
  id: string; // crypto.randomUUID()
  topic: Topic;
  author: string;
  title: string;
  body: string;
  priority: Priority;
  publishedAt: string; // ISO 8601, set by the broker
}

export interface ActiveSubscriberInfo {
  clientId: string;
  username: string | null;
  topics: Topic[];
}

export interface PublisherInfo {
  username: string;
  online: boolean;
  postCount: number;
  topics: Topic[];
  lastPublishedAt: string | null;
}

export interface BrokerStats {
  clients: number;
  subscribers: Record<Topic, number>;
  stored: Record<Topic, number>;
  activeSubscribers: ActiveSubscriberInfo[];
  publishers: PublisherInfo[];
}

export interface UserProfile {
  id: string;
  username: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
  subscriptions: Topic[];
}

// Client -> broker
export type ClientMessage =
  | { type: 'subscribe'; topic: Topic }
  | { type: 'unsubscribe'; topic: Topic }
  | { type: 'publish'; topic: Topic; author: string; title: string; body: string; priority: Priority };

export type PublishInput = Omit<Extract<ClientMessage, { type: 'publish' }>, 'type'>;

// Broker -> client
export type ErrorCode =
  | 'INVALID_JSON'
  | 'MESSAGE_TOO_LARGE'
  | 'UNKNOWN_TYPE'
  | 'INVALID_TOPIC'
  | 'INVALID_FIELD'
  | 'NOT_SUBSCRIBED';

export type ServerMessage =
  | { type: 'welcome'; clientId: string; topics: readonly Topic[] }
  | {
      type: 'ack';
      action: 'subscribe' | 'unsubscribe' | 'publish';
      topic: Topic;
      notificationId?: string;
      delivered?: number;
    }
  | { type: 'notification'; notification: Notification; replay: boolean }
  | { type: 'error'; code: ErrorCode; message: string };
