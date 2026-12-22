import { useEffect, useState } from 'react';
import type { Status } from '../lib/brokerClient';

const LABEL: Record<Status, string> = {
  connecting: 'Connecting',
  open: 'Live',
  reconnecting: 'Reconnecting',
  closed: 'Offline',
};

export function ConnectionBadge({ status, clientId }: { status: Status; clientId: string | null }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (status !== 'connecting') return;
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, [status]);

  return (
    <div className="badge-wrap">
      <span className={`badge badge-${status}`} title={clientId ? `Session ID: ${clientId}` : undefined}>
        <span className="status-dot" aria-hidden="true" />
        {LABEL[status]}
        {clientId && <span className="badge-id">{clientId.slice(0, 8)}</span>}
      </span>
      {status === 'connecting' && slow && (
        <span className="wake-note">Waking server… first boot can take ~30–60s</span>
      )}
    </div>
  );
}
