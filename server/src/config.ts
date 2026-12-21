import { LIMITS } from '@pubsub/shared';

export interface ServerConfig {
  port: number;
  dbPath: string;
  heartbeatIntervalMs: number;
  maxHistoryPerTopic: number;
  corsOrigin: string;
  tokenSecret: string;
  staticDir?: string;
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const staticDir = overrides.staticDir ?? process.env.STATIC_DIR;
  return {
    port: overrides.port ?? Number(process.env.PORT ?? 8080),
    dbPath: overrides.dbPath ?? process.env.DB_PATH ?? './data/pubsub.db',
    heartbeatIntervalMs: overrides.heartbeatIntervalMs ?? Number(process.env.HEARTBEAT_INTERVAL_MS ?? 30_000),
    maxHistoryPerTopic:
      overrides.maxHistoryPerTopic ?? Number(process.env.MAX_HISTORY_PER_TOPIC ?? LIMITS.historyPerTopic),
    corsOrigin: overrides.corsOrigin ?? process.env.CORS_ORIGIN ?? '*',
    tokenSecret: overrides.tokenSecret ?? process.env.TOKEN_SECRET ?? 'dev-pubsub-token-secret',
    staticDir: staticDir?.trim() ? staticDir.trim() : undefined,
  };
}
