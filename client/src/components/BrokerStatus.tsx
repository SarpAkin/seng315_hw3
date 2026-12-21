import { useEffect, useState } from 'react';
import { TOPICS } from '@pubsub/shared';
import type { BrokerStats } from '@pubsub/shared';
import { STATS_POLL_INTERVAL_MS } from '../config';
import { fetchBrokerStats } from '../lib/statsClient';

export function BrokerStatus() {
  const [stats, setStats] = useState<BrokerStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await fetchBrokerStats();
        if (!cancelled) {
          setStats(data);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void load();
    const id = setInterval(load, STATS_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <section className="panel status-card">
      <h2>Broker status</h2>
      {failed && <p className="field-error">Status unavailable</p>}
      {stats && (
        <>
          <p>Clients online: {stats.clients}</p>
          <table>
            <thead>
              <tr>
                <th>Channel</th>
                <th>Subscribers</th>
                <th>Stored Posts</th>
              </tr>
            </thead>
            <tbody>
              {TOPICS.map((t) => (
                <tr key={t}>
                  <td>#{t}</td>
                  <td>{stats.subscribers[t]}</td>
                  <td>{stats.stored[t]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
