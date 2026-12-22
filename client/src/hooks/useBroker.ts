import { useCallback, useEffect, useRef, useState } from 'react';
import type { Notification, PublishInput, ServerMessage, Topic } from '@pubsub/shared';
import { BROKER_URL, MAX_NOTIFICATIONS } from '../config';
import { BrokerClient, type Status } from '../lib/brokerClient';

export { BROKER_URL };

const TOAST_TTL_MS = 5500;
const MAX_TOASTS = 3;

export interface FeedItem {
  notification: Notification;
  replay: boolean;
}
type Ack = Extract<ServerMessage, { type: 'ack' }>;
type ErrorMsg = Extract<ServerMessage, { type: 'error' }>;

export function useBroker(token: string | null, initialSubscriptions: Topic[] = []) {
  const clientRef = useRef<BrokerClient | null>(null);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const [status, setStatus] = useState<Status>(token ? 'connecting' : 'closed');
  const [clientId, setClientId] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<Topic[]>(initialSubscriptions);
  const [notifications, setNotifications] = useState<FeedItem[]>([]);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const [lastAck, setLastAck] = useState<Ack | null>(null);
  const [lastError, setLastError] = useState<ErrorMsg | null>(null);

  const clearAllToastTimers = useCallback(() => {
    for (const timer of toastTimersRef.current.values()) clearTimeout(timer);
    toastTimersRef.current.clear();
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    setSubscriptions(initialSubscriptions);
  }, [initialSubscriptions]);

  useEffect(() => {
    if (!token) {
      clearAllToastTimers();
      clientRef.current = null;
      setStatus('closed');
      setClientId(null);
      setNotifications([]);
      setToasts([]);
      setLastAck(null);
      setLastError(null);
      return;
    }

    clearAllToastTimers();
    setNotifications([]);
    setToasts([]);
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
            setNotifications((prev) => prev.filter((item) => item.notification.topic !== m.topic));
            setToasts((prev) => prev.filter((t) => t.topic !== m.topic));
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
          if (!m.replay) {
            const incoming = m.notification;
            setToasts((prev) =>
              prev.some((t) => t.id === incoming.id) ? prev : [incoming, ...prev].slice(0, MAX_TOASTS),
            );
            const timer = setTimeout(() => {
              toastTimersRef.current.delete(incoming.id);
              setToasts((prev) => prev.filter((t) => t.id !== incoming.id));
            }, TOAST_TTL_MS);
            toastTimersRef.current.set(incoming.id, timer);
          }
          break;
      }
    });
    client.connect();
    return () => {
      clearAllToastTimers();
      offStatus();
      offMsg();
      client.close();
      clientRef.current = null;
    };
  }, [token, clearAllToastTimers]);

  const subscribe = useCallback((topic: Topic) => {
    clientRef.current?.subscribe(topic);
    setSubscriptions((s) => (s.includes(topic) ? s : [...s, topic]));
  }, []);
  const unsubscribe = useCallback((topic: Topic) => {
    clientRef.current?.unsubscribe(topic);
    setSubscriptions((s) => s.filter((t) => t !== topic));
    setNotifications((prev) => prev.filter((item) => item.notification.topic !== topic));
    setToasts((prev) => prev.filter((t) => t.topic !== topic));
  }, []);
  const publish = useCallback((input: PublishInput) => clientRef.current?.publish(input) ?? false, []);
  const sendRaw = useCallback((text: string) => clientRef.current?.sendRaw(text) ?? false, []);
  const clearNotifications = useCallback(() => setNotifications([]), []);

  return {
    status,
    clientId,
    subscriptions,
    notifications,
    toasts,
    lastAck,
    lastError,
    subscribe,
    unsubscribe,
    publish,
    sendRaw,
    clearNotifications,
    dismissToast,
  };
}
