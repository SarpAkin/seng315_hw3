import { useEffect, useState } from 'react';
import { TOPICS } from '@pubsub/shared';
import type { BrokerStats, Topic } from '@pubsub/shared';
import { STATS_POLL_INTERVAL_MS } from '../config';
import { fetchBrokerStats } from '../lib/statsClient';
import { avatarColor, avatarInitials } from '../lib/uiHelpers';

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

  const subscribersByTopic = (topic: Topic): string[] => {
    if (!stats) return [];
    const handles = stats.activeSubscribers
      .filter((s) => s.topics.includes(topic))
      .map((s) => (s.username ? `@${s.username}` : `guest·${s.clientId.slice(0, 6)}`));
    return [...new Set(handles)];
  };

  return (
    <section className="panel status-card">
      <div className="panel-head">
        <div>
          <h2>Live Broker Overview</h2>
          <p className="muted">Real-time view of active channel subscribers, available publishers, and stored posts</p>
        </div>
        {stats && (
          <div className="kpi-row">
            <span className="kpi-pill">
              <span className="kpi-dot" aria-hidden="true" />
              <strong>{stats.clients}</strong> online
            </span>
            <span className="kpi-pill">
              <strong>{stats.activeSubscribers.length}</strong> active subscribers
            </span>
            <span className="kpi-pill">
              <strong>{stats.publishers.length}</strong> publishers
            </span>
            <span className="kpi-pill">
              <strong>{totalPosts}</strong> stored posts
            </span>
          </div>
        )}
      </div>

      {failed && <p className="field-error">Broker status unavailable — retrying…</p>}

      {stats && (
        <>
          <div className="status-grid">
            {TOPICS.map((t) => {
              const handles = subscribersByTopic(t);
              return (
                <div key={t} className={`stat-tile topic-${t}`}>
                  <span className={`topic-pill topic-${t}`}>#{t}</span>
                  <div className="stat-metrics">
                    <div>
                      <span className="stat-num">{stats.subscribers[t]}</span>
                      <span className="stat-label">live subs</span>
                    </div>
                    <div>
                      <span className="stat-num">{stats.stored[t]}</span>
                      <span className="stat-label">posts</span>
                    </div>
                  </div>
                  <div className="tile-subs">
                    {handles.length === 0 ? (
                      <span className="tile-subs-empty">No live followers</span>
                    ) : (
                      handles.map((h) => (
                        <span key={h} className="mini-handle">
                          {h}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="directory-grid">
            <div className="directory-box">
              <div className="directory-head">
                <h3>Available Subscribers</h3>
                <span className="count-badge">{stats.activeSubscribers.length}</span>
              </div>
              {stats.activeSubscribers.length === 0 ? (
                <p className="muted">No active subscribers yet. Log in and join a channel to appear here.</p>
              ) : (
                <ul className="directory-list">
                  {stats.activeSubscribers.map((sub) => {
                    const label = sub.username ?? `guest-${sub.clientId.slice(0, 6)}`;
                    return (
                      <li key={sub.clientId} className="directory-item">
                        <div
                          className="avatar avatar-sm"
                          style={{ backgroundColor: avatarColor(label) }}
                          aria-hidden="true"
                        >
                          {avatarInitials(label)}
                        </div>
                        <div className="directory-info">
                          <div className="directory-row">
                            <span className="directory-name">{sub.username ? `@${sub.username}` : label}</span>
                            <span className="presence-pill presence-online">
                              <span className="presence-dot" aria-hidden="true" />
                              Listening
                            </span>
                            <span className="directory-id">{sub.clientId.slice(0, 8)}</span>
                          </div>
                          <div className="directory-topics">
                            {sub.topics.map((topic) => (
                              <span key={topic} className={`topic-pill topic-${topic}`}>
                                #{topic}
                              </span>
                            ))}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="directory-box">
              <div className="directory-head">
                <h3>Available Publishers</h3>
                <span className="count-badge">{stats.publishers.length}</span>
              </div>
              {stats.publishers.length === 0 ? (
                <p className="muted">No publishers online or recorded yet. Log in or publish a post to appear here.</p>
              ) : (
                <ul className="directory-list">
                  {stats.publishers.map((pub) => (
                    <li key={pub.username} className="directory-item">
                      <div
                        className="avatar avatar-sm"
                        style={{ backgroundColor: avatarColor(pub.username) }}
                        aria-hidden="true"
                      >
                        {avatarInitials(pub.username)}
                      </div>
                      <div className="directory-info">
                        <div className="directory-row">
                          <span className="directory-name">@{pub.username}</span>
                          <span className={`presence-pill ${pub.online ? 'presence-online' : 'presence-offline'}`}>
                            <span className="presence-dot" aria-hidden="true" />
                            {pub.online ? 'Online' : 'Offline'}
                          </span>
                          <span className="directory-meta">
                            {pub.postCount} post{pub.postCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="directory-topics">
                          {pub.topics.length === 0 ? (
                            <span className="tile-subs-empty">Ready to publish</span>
                          ) : (
                            pub.topics.map((topic) => (
                              <span key={topic} className={`topic-pill topic-${topic}`}>
                                #{topic}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
