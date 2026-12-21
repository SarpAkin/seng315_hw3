import type { IncomingMessage, ServerResponse } from 'node:http';
import { LIMITS, TOPICS } from '@pubsub/shared';
import type { AuthResponse, Topic } from '@pubsub/shared';
import { signToken, verifyToken } from './auth';
import type { Broker } from './broker';
import { DuplicateUsernameError, type UserRepository } from './storage/userRepository';

const MAX_HTTP_BODY_BYTES = 16 * 1024;

export interface HttpHandlerDeps {
  broker: Broker;
  userRepo: UserRepository;
  tokenSecret: string;
  corsOrigin: string;
}

const isTopic = (value: unknown): value is Topic => TOPICS.includes(value as Topic);

function setCorsHeaders(res: ServerResponse, corsOrigin: string): void {
  res.setHeader('Access-Control-Allow-Origin', corsOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload));
}

function readJsonBody(req: IncomingMessage): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      total += chunk.length;
      if (total > MAX_HTTP_BODY_BYTES) {
        aborted = true;
        resolve({ ok: false, status: 413, error: 'Request body too large' });
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      try {
        const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          resolve({ ok: false, status: 400, error: 'Body must be a JSON object' });
          return;
        }
        resolve({ ok: true, data: parsed as Record<string, unknown> });
      } catch {
        resolve({ ok: false, status: 400, error: 'Invalid JSON body' });
      }
    });

    req.on('error', () => {
      if (!aborted) resolve({ ok: false, status: 400, error: 'Failed to read request body' });
    });
  });
}

function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function createHttpHandler({ broker, userRepo, tokenSecret, corsOrigin }: HttpHandlerDeps) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    setCorsHeaders(res, corsOrigin);

    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }

    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;

    if (req.method === 'GET' && pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
      return;
    }

    if (req.method === 'GET' && pathname === '/stats') {
      sendJson(res, 200, broker.stats());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      if (!body.ok) {
        sendJson(res, body.status, { error: body.error });
        return;
      }

      const { username, password, topics } = body.data;
      if (typeof username !== 'string') {
        sendJson(res, 400, { error: 'username must be a string' });
        return;
      }
      const trimmedUsername = username.trim();
      if (trimmedUsername.length < 1 || trimmedUsername.length > LIMITS.usernameMax) {
        sendJson(res, 400, { error: `username must be 1-${LIMITS.usernameMax} characters` });
        return;
      }

      if (typeof password !== 'string' || password.length < LIMITS.passwordMin) {
        sendJson(res, 400, { error: `password must be at least ${LIMITS.passwordMin} characters` });
        return;
      }

      let initialTopics: Topic[] = [];
      if (topics !== undefined) {
        if (!Array.isArray(topics) || !topics.every(isTopic)) {
          sendJson(res, 400, { error: `topics must be an array of valid channels: ${TOPICS.join(', ')}` });
          return;
        }
        initialTopics = [...new Set(topics)];
      }

      try {
        const user = userRepo.createUser(trimmedUsername, password, initialTopics);
        const subscriptions = userRepo.getSubscriptions(user.id);
        const token = signToken(user, tokenSecret);
        const response: AuthResponse = { token, user, subscriptions };
        sendJson(res, 201, response);
      } catch (err) {
        if (err instanceof DuplicateUsernameError) {
          sendJson(res, 409, { error: err.message });
          return;
        }
        console.error('[error] register failed', err);
        sendJson(res, 500, { error: 'Internal server error' });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      if (!body.ok) {
        sendJson(res, body.status, { error: body.error });
        return;
      }

      const { username, password } = body.data;
      if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
        sendJson(res, 400, { error: 'username and password are required' });
        return;
      }

      const user = userRepo.verifyCredentials(username, password);
      if (!user) {
        sendJson(res, 401, { error: 'Invalid username or password' });
        return;
      }

      const subscriptions = userRepo.getSubscriptions(user.id);
      const token = signToken(user, tokenSecret);
      const response: AuthResponse = { token, user, subscriptions };
      sendJson(res, 200, response);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/me') {
      const token = extractBearerToken(req);
      if (!token) {
        sendJson(res, 401, { error: 'Missing authorization token' });
        return;
      }

      const payload = verifyToken(token, tokenSecret);
      if (!payload) {
        sendJson(res, 401, { error: 'Invalid or expired token' });
        return;
      }

      const user = userRepo.findById(payload.sub);
      if (!user) {
        sendJson(res, 401, { error: 'User not found' });
        return;
      }

      const subscriptions = userRepo.getSubscriptions(user.id);
      sendJson(res, 200, { user, subscriptions });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
  };
}
