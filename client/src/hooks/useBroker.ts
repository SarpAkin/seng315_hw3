import { useCallback, useEffect, useRef, useState } from 'react';
import type { Notification, PublishInput, ServerMessage, Topic } from '@pubsub/shared';
import { BrokerClient, type Status } from '../lib/brokerClient';

export const BROKER_URL: string = import.meta.env.VITE_BROKER_URL ?? 'ws://localhost:8080';
const MAX_NOTIFICATIONS = 50;

export interface FeedItem {
  notification: Notification;
  replay: boolean;
}
type Ack = Extract<ServerMessage, { type: 'ack' }>;
type ErrorMsg = Extract<ServerMessage, { type: 'error' }>;

export function useBroker() {
  const clientRef = useRef<BrokerClient | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [clientId, setClientId] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<Topic[]>([]);
  const [notifications, setNotifications] = useState<FeedItem[]>([]);
  const [lastAck, setLastAck] = useState<Ack | null>(null);
  const [lastError, setLastError] = useState<ErrorMsg | null>(null);

  useEffect(() => {
    const client = new BrokerClient(BROKER_URL);
    clientRef.current = client;
    const offStatus = client.onStatus(setStatus);
    const offMsg = client.onMessage((m) => {
      switch (m.type) {
        case 'welcome':
          setClientId(m.clientId);
          break;
        case 'ack':
          setLastAck(m);
          setLastError(null);
          break;
        case 'error':
          setLastError(m);
          break;
        case 'notification':
          setNotifications((prev) =>
            prev.some((p) => p.notification.id === m.notification.id)
              ? prev
              : [{ notification: m.notification, replay: m.replay }, ...prev].slice(0, MAX_NOTIFICATIONS),
          );
          break;
      }
    });
    client.connect();
    return () => {
      offStatus();
      offMsg();
      client.close();
    };
  }, []);

  const subscribe = useCallback((topic: Topic) => {
    clientRef.current?.subscribe(topic);
    setSubscriptions((s) => (s.includes(topic) ? s : [...s, topic]));
  }, []);
  const unsubscribe = useCallback((topic: Topic) => {
    clientRef.current?.unsubscribe(topic);
    setSubscriptions((s) => s.filter((t) => t !== topic));
  }, []);
  const publish = useCallback((input: PublishInput) => clientRef.current?.publish(input) ?? false, []);
  const sendRaw = useCallback((text: string) => clientRef.current?.sendRaw(text) ?? false, []);
  const clearNotifications = useCallback(() => setNotifications([]), []);

  return {
    status,
    clientId,
    subscriptions,
    notifications,
    lastAck,
    lastError,
    subscribe,
    unsubscribe,
    publish,
    sendRaw,
    clearNotifications,
  };
}
