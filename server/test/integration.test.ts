import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { AuthResponse, ServerMessage } from '@pubsub/shared';
import { startServer, type RunningServer } from '../src/server';

let server: RunningServer;
beforeAll(async () => {
  server = await startServer(0, { dbPath: ':memory:' });
});
afterAll(() => server.close());

interface TestClient {
  ws: WebSocket;
  msgs: ServerMessage[];
  waitFor(pred: (m: ServerMessage) => boolean): Promise<ServerMessage>;
}

function connect(token?: string): Promise<TestClient> {
  return new Promise((resolve) => {
    const query = token ? `?token=${encodeURIComponent(token)}` : '';
    const ws = new WebSocket(`ws://localhost:${server.port}${query}`);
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
    await cl.waitFor((m) => m.type === 'ack' && m.action === 'subscribe' && m.topic === topic);
  };
  await sub(a, 'sports');
  await sub(b, 'sports');
  await sub(c, 'weather');

  const publisher = await connect();
  publisher.ws.send(
    JSON.stringify({
      type: 'publish',
      topic: 'sports',
      author: 'reporter',
      title: 'Goal',
      body: 'Late winner',
      priority: 'urgent',
    }),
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

it('registers, logs in, restores /api/me, auto-subscribes on WS connect, and persists channel changes', async () => {
  const baseUrl = `http://localhost:${server.port}`;

  // Register user with initial channels
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'melih', password: 'secret123', topics: ['tech'] }),
  });
  expect(regRes.status).toBe(201);
  const regData = (await regRes.json()) as AuthResponse;
  expect(regData.user.username).toBe('melih');
  expect(regData.subscriptions).toEqual(['tech']);

  // Duplicate username -> 409
  const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'melih', password: 'secret123', topics: [] }),
  });
  expect(dupRes.status).toBe(409);

  // Bad password -> 401
  const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'melih', password: 'wrongpassword' }),
  });
  expect(badLogin.status).toBe(401);

  // Valid login -> 200
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'melih', password: 'secret123' }),
  });
  expect(loginRes.status).toBe(200);
  const loginData = (await loginRes.json()) as AuthResponse;

  // Connect with token -> auto-subscribes to 'tech'
  const authed = await connect(loginData.token);
  await authed.waitFor((m) => m.type === 'ack' && m.action === 'subscribe' && m.topic === 'tech');

  // Subscribe to 'alerts' and publish to 'tech' (author derived from logged-in user)
  authed.ws.send(JSON.stringify({ type: 'subscribe', topic: 'alerts' }));
  await authed.waitFor((m) => m.type === 'ack' && m.action === 'subscribe' && m.topic === 'alerts');

  authed.ws.send(
    JSON.stringify({
      type: 'publish',
      topic: 'tech',
      author: 'ignored_name',
      title: 'SQLite live',
      body: 'Persisted posts work!',
      priority: 'normal',
    }),
  );
  const notif = await authed.waitFor(
    (m) => m.type === 'notification' && m.notification.title === 'SQLite live',
  );
  expect(notif).toMatchObject({
    type: 'notification',
    replay: false,
    notification: { author: 'melih', topic: 'tech' },
  });

  // Verify /api/me reflects persisted subscriptions
  const meRes = await fetch(`${baseUrl}/api/me`, {
    headers: { Authorization: `Bearer ${loginData.token}` },
  });
  expect(meRes.status).toBe(200);
  const meData = (await meRes.json()) as { user: { username: string }; subscriptions: string[] };
  expect(meData.user.username).toBe('melih');
  expect(meData.subscriptions).toEqual(['tech', 'alerts']);

  // Verify /stats exposes active subscribers and publishers for demo visibility
  const statsRes = await fetch(`${baseUrl}/stats`);
  expect(statsRes.status).toBe(200);
  const statsData = (await statsRes.json()) as {
    activeSubscribers: { username: string | null; topics: string[] }[];
    publishers: { username: string; online: boolean; postCount: number; topics: string[] }[];
  };
  expect(statsData.activeSubscribers).toContainEqual(
    expect.objectContaining({ username: 'melih', topics: ['tech', 'alerts'] }),
  );
  expect(statsData.publishers).toContainEqual(
    expect.objectContaining({ username: 'melih', online: true, postCount: 1, topics: ['tech'] }),
  );

  authed.ws.close();
});

it('serves built static files and SPA fallback when staticDir is configured', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pubsub-static-'));
  fs.mkdirSync(path.join(tmpDir, 'assets'));
  fs.writeFileSync(path.join(tmpDir, 'index.html'), '<!doctype html><div id="root">ok</div>');
  fs.writeFileSync(path.join(tmpDir, 'assets', 'app.js'), 'console.log("hi");');

  const staticServer = await startServer(0, { dbPath: ':memory:', staticDir: tmpDir });
  try {
    const base = `http://localhost:${staticServer.port}`;

    const rootRes = await fetch(`${base}/`);
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get('content-type')).toContain('text/html');
    expect(await rootRes.text()).toContain('<div id="root">ok</div>');

    const assetRes = await fetch(`${base}/assets/app.js`);
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('content-type')).toContain('application/javascript');
    expect(await assetRes.text()).toContain('console.log("hi")');

    const spaRes = await fetch(`${base}/channels/tech`);
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toContain('<div id="root">ok</div>');

    const missingApi = await fetch(`${base}/api/does-not-exist`);
    expect(missingApi.status).toBe(404);

    const traversal = await fetch(`${base}/..%2F..%2Fpackage.json`);
    expect(traversal.status).toBe(403);
  } finally {
    await staticServer.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
