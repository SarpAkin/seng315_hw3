import http from 'node:http';
import { TOPICS } from '@pubsub/shared';
import type { ServerMessage } from '@pubsub/shared';
import { WebSocketServer, WebSocket } from 'ws';
import { verifyToken } from './auth';
import { Broker } from './broker';
import { loadConfig, type ServerConfig } from './config';
import { createHttpHandler } from './httpRoutes';
import { createDatabase } from './storage/database';
import { SqliteHistoryRepository } from './storage/sqliteHistoryRepository';
import { UserRepository } from './storage/userRepository';
import { parseClientMessage } from './validation';

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export type ServerOptions = Partial<Omit<ServerConfig, 'port'>>;

export function startServer(port: number, options: ServerOptions = {}): Promise<RunningServer> {
  const config = loadConfig({ ...options, port });
  const db = createDatabase(config.dbPath);
  const historyRepo = new SqliteHistoryRepository(db, config.maxHistoryPerTopic);
  const userRepo = new UserRepository(db);

  const sockets = new Map<string, WebSocket>();
  const alive = new WeakSet<WebSocket>();

  const send = (clientId: string, msg: ServerMessage): void => {
    const ws = sockets.get(clientId);
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };

  const broker = new Broker(send, undefined, historyRepo, userRepo);
  const httpHandler = createHttpHandler({
    broker,
    userRepo,
    tokenSecret: config.tokenSecret,
    corsOrigin: config.corsOrigin,
    staticDir: config.staticDir,
  });

  const httpServer = http.createServer((req, res) => {
    void httpHandler(req, res).catch((err) => {
      console.error('[error] http handler failed', err);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    });
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on('connection', (ws, req) => {
    const clientId = crypto.randomUUID();
    sockets.set(clientId, ws);
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));

    const url = new URL(req.url ?? '/', 'http://localhost');
    const token = url.searchParams.get('token');
    const payload = token ? verifyToken(token, config.tokenSecret) : null;
    const user = payload ? userRepo.findById(payload.sub) : null;

    broker.connect(clientId, user ?? undefined);
    send(clientId, { type: 'welcome', clientId, topics: TOPICS });

    if (user) {
      for (const topic of userRepo.getSubscriptions(user.id)) {
        broker.subscribe(clientId, topic, { persist: false });
      }
    }

    ws.on('message', (data) => {
      try {
        const parsed = parseClientMessage(data.toString());
        if (!parsed.ok) {
          send(clientId, { type: 'error', code: parsed.code, message: parsed.message });
          return;
        }
        broker.handle(clientId, parsed.message);
      } catch (err) {
        console.error('[error] handler failed', err);
        send(clientId, { type: 'error', code: 'INVALID_FIELD', message: 'Internal error' });
      }
    });

    ws.on('close', () => {
      sockets.delete(clientId);
      broker.disconnect(clientId);
    });
    ws.on('error', (err) => console.error('[error] socket', err));
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, config.heartbeatIntervalMs);

  return new Promise((resolve) => {
    httpServer.listen(config.port, () => {
      const address = httpServer.address();
      const actual = typeof address === 'object' && address ? address.port : config.port;
      console.log(`Broker listening on port ${actual}`);
      resolve({
        port: actual,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(heartbeat);
            for (const ws of wss.clients) ws.terminate();
            wss.close(() =>
              httpServer.close(() => {
                db.close();
                done();
              }),
            );
          }),
      });
    });
  });
}

// Run only when executed directly (not when imported by tests).
if (!process.env.VITEST) {
  const cfg = loadConfig();
  void startServer(cfg.port, cfg).then((server) => {
    process.on('SIGTERM', () => {
      void server.close().then(() => process.exit(0));
    });
  });
}
