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

  const totalPosts = stats ? TOPICS.reduce((sum, t) => sum + stats.stored[t], 0) : 0;

  return (
    <section className="panel status-card">
      <div className="panel-head">
        <h2>Live Broker Overview</h2>
        {stats && (
          <div className="kpi-row">
            <span className="kpi-pill">
              <span className="kpi-dot" aria-hidden="true" />
              <strong>{stats.clients}</strong> online
            </span>
            <span className="kpi-pill">
              <strong>{totalPosts}</strong> stored posts
            </span>
          </div>
        )}
      </div>

      {failed && <p className="field-error">Broker status unavailable — retrying…</p>}

      {stats && (
        <div className="status-grid">
          {TOPICS.map((t) => (
            <div key={t} className={`stat-tile topic-${t}`}>
              <span className={`topic-pill topic-${t}`}>#{t}</span>
              <div className="stat-metrics">
                <div>
                  <span className="stat-num">{stats.subscribers[t]}</span>
                  <span className="stat-label">live</span>
                </div>
                <div>
                  <span className="stat-num">{stats.stored[t]}</span>
                  <span className="stat-label">posts</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
