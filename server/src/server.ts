import http from 'node:http';
import { TOPICS } from '@pubsub/shared';
import { WebSocketServer, WebSocket } from 'ws';
import { Broker } from './broker';
import { parseClientMessage } from './validation';
import type { ServerMessage } from '@pubsub/shared';

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export function startServer(port: number): Promise<RunningServer> {
  const sockets = new Map<string, WebSocket>();
  const alive = new WeakSet<WebSocket>();

  const send = (clientId: string, msg: ServerMessage): void => {
    const ws = sockets.get(clientId);
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  const broker = new Broker(send);

  const httpServer = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
    } else if (req.method === 'GET' && req.url === '/stats') {
      res
        .writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' })
        .end(JSON.stringify(broker.stats()));
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
    }
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID();
    sockets.set(clientId, ws);
    alive.add(ws);
    broker.connect(clientId);
    ws.on('pong', () => alive.add(ws));

    send(clientId, { type: 'welcome', clientId, topics: TOPICS });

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
  }, 30_000);

  return new Promise((resolve) => {
    httpServer.listen(port, () => {
      const address = httpServer.address();
      const actual = typeof address === 'object' && address ? address.port : port;
      console.log(`Broker listening on port ${actual}`);
      resolve({
        port: actual,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(heartbeat);
            for (const ws of wss.clients) ws.terminate();
            wss.close(() => httpServer.close(() => done()));
          }),
      });
    });
  });
}

// Run only when executed directly (not when imported by tests).
if (!process.env.VITEST) {
  void startServer(Number(process.env.PORT ?? 8080)).then((server) => {
    process.on('SIGTERM', () => {
      void server.close().then(() => process.exit(0));
    });
  });
}
