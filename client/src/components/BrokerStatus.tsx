import { useEffect, useState } from 'react';
import { TOPICS } from '@pubsub/shared';
import type { Topic } from '@pubsub/shared';
import { BROKER_URL } from '../hooks/useBroker';

interface Stats {
  clients: number;
  subscribers: Record<Topic, number>;
  stored: Record<Topic, number>;
}

const STATS_URL = BROKER_URL.replace(/^ws/, 'http').replace(/\/$/, '') + '/stats';

export function BrokerStatus() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(STATS_URL);
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Stats;
        if (!cancelled) {
          setStats(data);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void load();
    const id = setInterval(load, 3000);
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
                <th>Topic</th>
                <th>Subscribers</th>
                <th>Stored</th>
              </tr>
            </thead>
            <tbody>
              {TOPICS.map((t) => (
                <tr key={t}>
                  <td>{t}</td>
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
