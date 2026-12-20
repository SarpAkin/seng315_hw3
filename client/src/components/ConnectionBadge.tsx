import { useEffect, useState } from 'react';
import type { Status } from '../lib/brokerClient';

const LABEL: Record<Status, string> = {
  connecting: 'Connecting',
  open: 'Connected',
  reconnecting: 'Reconnecting',
  closed: 'Closed',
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
      <span className={`badge badge-${status}`}>
        {LABEL[status]}
        {clientId && ` · ${clientId.slice(0, 8)}`}
      </span>
      {status === 'connecting' && slow && <span className="note">Waking server… this can take about a minute.</span>}
    </div>
  );
}
