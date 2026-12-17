import { afterAll, beforeAll, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ServerMessage } from '@pubsub/shared';
import { startServer, type RunningServer } from '../src/server';

let server: RunningServer;
beforeAll(async () => {
  server = await startServer(0);
});
afterAll(() => server.close());

interface TestClient {
  ws: WebSocket;
  msgs: ServerMessage[];
  waitFor(pred: (m: ServerMessage) => boolean): Promise<ServerMessage>;
}

function connect(): Promise<TestClient> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${server.port}`);
    const msgs: ServerMessage[] = [];
    const waiters: { pred: (m: ServerMessage) => boolean; res: (m: ServerMessage) => void }[] = [];
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as ServerMessage;
      msgs.push(m);
      for (const w of [...waiters]) {
        if (w.pred(m)) {
          waiters.splice(waiters.indexOf(w), 1);
          w.res(m);
        }
      }
    });
    const client: TestClient = {
      ws,
      msgs,
      waitFor: (pred) => {
        const hit = msgs.find(pred);
        return hit ? Promise.resolve(hit) : new Promise((res) => waiters.push({ pred, res }));
      },
    };
    client.waitFor((m) => m.type === 'welcome').then(() => resolve(client));
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

it('routes a publish only to subscribers of that topic', async () => {
  const [a, b, c] = await Promise.all([connect(), connect(), connect()]);
  const sub = async (cl: TestClient, topic: string) => {
    cl.ws.send(JSON.stringify({ type: 'subscribe', topic }));
    await cl.waitFor((m) => m.type === 'ack' && m.action === 'subscribe');
  };
  await sub(a, 'sports');
  await sub(b, 'sports');
  await sub(c, 'weather');

  const publisher = await connect();
  publisher.ws.send(
    JSON.stringify({ type: 'publish', topic: 'sports', title: 'Goal', body: 'Late winner', priority: 'urgent' }),
  );
  const ack = await publisher.waitFor((m) => m.type === 'ack' && m.action === 'publish');
  expect(ack).toMatchObject({ delivered: 2 });
  await a.waitFor((m) => m.type === 'notification');
  await b.waitFor((m) => m.type === 'notification');
  await sleep(100);

  const count = (cl: TestClient) => cl.msgs.filter((m) => m.type === 'notification').length;
  expect([count(a), count(b), count(c)]).toEqual([1, 1, 0]);

  for (const cl of [a, b, c, publisher]) cl.ws.close();
});
