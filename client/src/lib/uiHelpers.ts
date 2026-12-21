import type { Topic } from '@pubsub/shared';

export const CHANNEL_META: Record<Topic, { label: string; tagline: string }> = {
  news: { label: 'news', tagline: 'Breaking headlines & updates' },
  sports: { label: 'sports', tagline: 'Scores, highlights & match chatter' },
  weather: { label: 'weather', tagline: 'Forecasts & conditions' },
  tech: { label: 'tech', tagline: 'Engineering, launches & dev talk' },
  alerts: { label: 'alerts', tagline: 'High-priority advisories' },
};

const AVATAR_PALETTE = [
  '#2563eb',
  '#7c3aed',
  '#059669',
  '#d97706',
  '#e11d48',
  '#0284c7',
  '#4f46e5',
  '#0d9488',
];

export function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function avatarInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}
