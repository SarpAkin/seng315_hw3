import { LIMITS, PRIORITIES, TOPICS } from '@pubsub/shared';
import type { ClientMessage, ErrorCode, Priority, Topic } from '@pubsub/shared';

export type ParseResult =
  | { ok: true; message: ClientMessage }
  | { ok: false; code: ErrorCode; message: string };

const fail = (code: ErrorCode, message: string): ParseResult => ({ ok: false, code, message });

const isTopic = (v: unknown): v is Topic => TOPICS.includes(v as Topic);
const isPriority = (v: unknown): v is Priority => PRIORITIES.includes(v as Priority);

function checkText(value: unknown, field: string, max: number): string | ParseResult {
  if (typeof value !== 'string') return fail('INVALID_FIELD', `${field} must be a string`);
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > max) {
    return fail('INVALID_FIELD', `${field} must be 1-${max} characters`);
  }
  return trimmed;
}

export function parseClientMessage(raw: string): ParseResult {
  if (Buffer.byteLength(raw, 'utf8') > LIMITS.messageBytesMax) {
    return fail('MESSAGE_TOO_LARGE', `Message exceeds ${LIMITS.messageBytesMax} bytes`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return fail('INVALID_JSON', 'Message is not valid JSON');
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return fail('INVALID_JSON', 'Message must be a JSON object');
  }

  const obj = data as Record<string, unknown>;
  switch (obj.type) {
    case 'subscribe':
    case 'unsubscribe':
      if (!isTopic(obj.topic)) return fail('INVALID_TOPIC', `Unknown topic: ${String(obj.topic)}`);
      return { ok: true, message: { type: obj.type, topic: obj.topic } };
    case 'publish': {
      if (!isTopic(obj.topic)) return fail('INVALID_TOPIC', `Unknown topic: ${String(obj.topic)}`);
      const author = checkText(obj.author, 'author', LIMITS.usernameMax);
      if (typeof author !== 'string') return author;
      const title = checkText(obj.title, 'title', LIMITS.titleMax);
      if (typeof title !== 'string') return title;
      const body = checkText(obj.body, 'body', LIMITS.bodyMax);
      if (typeof body !== 'string') return body;
      if (!isPriority(obj.priority)) {
        return fail('INVALID_FIELD', `priority must be one of: ${PRIORITIES.join(', ')}`);
      }
      return {
        ok: true,
        message: { type: 'publish', topic: obj.topic, author, title, body, priority: obj.priority },
      };
    }
    default:
      return fail('UNKNOWN_TYPE', `Unknown message type: ${String(obj.type)}`);
  }
}
