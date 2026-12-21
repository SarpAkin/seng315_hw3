import { useCallback, useEffect, useRef, useState } from 'react';
import type { Notification, PublishInput, ServerMessage, Topic } from '@pubsub/shared';
import { BROKER_URL, MAX_NOTIFICATIONS } from '../config';
import { BrokerClient, type Status } from '../lib/brokerClient';

export { BROKER_URL };

export interface FeedItem {
  notification: Notification;
  replay: boolean;
}
type Ack = Extract<ServerMessage, { type: 'ack' }>;
type ErrorMsg = Extract<ServerMessage, { type: 'error' }>;

export function useBroker(token: string | null, initialSubscriptions: Topic[] = []) {
  const clientRef = useRef<BrokerClient | null>(null);
  const [status, setStatus] = useState<Status>(token ? 'connecting' : 'closed');
  const [clientId, setClientId] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<Topic[]>(initialSubscriptions);
  const [notifications, setNotifications] = useState<FeedItem[]>([]);
  const [lastAck, setLastAck] = useState<Ack | null>(null);
  const [lastError, setLastError] = useState<ErrorMsg | null>(null);

  useEffect(() => {
    setSubscriptions(initialSubscriptions);
  }, [initialSubscriptions]);

  useEffect(() => {
    if (!token) {
      clientRef.current = null;
      setStatus('closed');
      setClientId(null);
      setNotifications([]);
      setLastAck(null);
      setLastError(null);
      return;
    }

    setNotifications([]);
    setLastAck(null);
    setLastError(null);

    const client = new BrokerClient(BROKER_URL, { token });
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
          if (m.action === 'subscribe') {
            setSubscriptions((prev) => (prev.includes(m.topic) ? prev : [...prev, m.topic]));
          } else if (m.action === 'unsubscribe') {
            setSubscriptions((prev) => prev.filter((t) => t !== m.topic));
          }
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
      clientRef.current = null;
    };
  }, [token]);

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
