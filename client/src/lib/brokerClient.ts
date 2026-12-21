import type { PublishInput, ServerMessage, Topic } from '@pubsub/shared';

export type Status = 'connecting' | 'open' | 'reconnecting' | 'closed';

const BACKOFF_MS = [1000, 2000, 4000, 8000, 10000];

export interface BrokerClientOptions {
  token?: string;
}

export class BrokerClient {
  private ws: WebSocket | null = null;
  private stopped = false;
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly topics = new Set<Topic>();
  private readonly messageListeners = new Set<(m: ServerMessage) => void>();
  private readonly statusListeners = new Set<(s: Status) => void>();
  private readonly authenticated: boolean;
  private readonly wsUrl: string;

  constructor(url: string, options: BrokerClientOptions = {}) {
    this.authenticated = Boolean(options.token);
    if (options.token) {
      const separator = url.includes('?') ? '&' : '?';
      this.wsUrl = `${url}${separator}token=${encodeURIComponent(options.token)}`;
    } else {
      this.wsUrl = url;
    }
  }

  connect(): void {
    this.stopped = false;
    this.setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');
    const ws = new WebSocket(this.wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.setStatus('open');
      // Authenticated sessions are auto-subscribed by the server from persisted DB state.
      if (!this.authenticated) {
        for (const topic of this.topics) this.sendJson({ type: 'subscribe', topic });
      }
    };
    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch (err) {
        console.warn('Ignoring malformed frame', err);
        return;
      }
      for (const fn of this.messageListeners) fn(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.stopped) return;
      this.setStatus('reconnecting');
      const delay = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)];
      this.attempt++;
      this.timer = setTimeout(() => this.connect(), delay);
    };
  }

  close(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.setStatus('closed');
  }

  subscribe(topic: Topic): void {
    this.topics.add(topic);
    this.sendJson({ type: 'subscribe', topic });
  }

  unsubscribe(topic: Topic): void {
    this.topics.delete(topic);
    this.sendJson({ type: 'unsubscribe', topic });
  }

  publish(input: PublishInput): boolean {
    return this.sendJson({ type: 'publish', ...input });
  }

  /** Sends a string unchecked; for the debug box only. */
  sendRaw(text: string): boolean {
    return this.sendText(text);
  }

  onMessage(fn: (m: ServerMessage) => void): () => void {
    this.messageListeners.add(fn);
    return () => this.messageListeners.delete(fn);
  }

  onStatus(fn: (s: Status) => void): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  private sendJson(obj: unknown): boolean {
    return this.sendText(JSON.stringify(obj));
  }

  private sendText(text: string): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(text);
    return true;
  }

  private setStatus(s: Status): void {
    for (const fn of this.statusListeners) fn(s);
  }
}
