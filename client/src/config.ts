function resolveBrokerUrl(): string {
  const configured = import.meta.env.VITE_BROKER_URL?.trim();
  if (configured) return configured;
  if (import.meta.env.DEV) return 'ws://localhost:8080';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

export const BROKER_URL: string = resolveBrokerUrl();
export const API_BASE_URL: string = BROKER_URL.replace(/^ws/, 'http').replace(/\/$/, '');
export const STATS_URL = `${API_BASE_URL}/stats`;
export const STATS_POLL_INTERVAL_MS = 3000;
export const MAX_NOTIFICATIONS = 50;
export const TOKEN_STORAGE_KEY = 'pubsub_auth_token';
