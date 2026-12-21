export const BROKER_URL: string = import.meta.env.VITE_BROKER_URL ?? 'ws://localhost:8080';
export const API_BASE_URL: string = BROKER_URL.replace(/^ws/, 'http').replace(/\/$/, '');
export const STATS_URL = `${API_BASE_URL}/stats`;
export const STATS_POLL_INTERVAL_MS = 3000;
export const MAX_NOTIFICATIONS = 50;
export const TOKEN_STORAGE_KEY = 'pubsub_auth_token';
