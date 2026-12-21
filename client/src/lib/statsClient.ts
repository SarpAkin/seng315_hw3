import type { BrokerStats } from '@pubsub/shared';
import { STATS_URL } from '../config';

export async function fetchBrokerStats(): Promise<BrokerStats> {
  const res = await fetch(STATS_URL);
  if (!res.ok) throw new Error(`Stats request failed (${res.status})`);
  return (await res.json()) as BrokerStats;
}
