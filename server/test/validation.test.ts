import { describe, expect, it } from 'vitest';
import { parseClientMessage } from '../src/validation';

const pub = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ type: 'publish', topic: 'news', author: 'alice', title: 'T', body: 'B', priority: 'normal', ...over });

const code = (raw: string) => {
  const r = parseClientMessage(raw);
  return r.ok ? 'OK' : r.code;
};

describe('parseClientMessage', () => {
  it('rejects oversized messages', () => {
    expect(code(pub({ body: 'x'.repeat(5000) }))).toBe('MESSAGE_TOO_LARGE');
  });
  it('rejects bad JSON and non-objects', () => {
    expect(code('{nope')).toBe('INVALID_JSON');
    expect(code('[1]')).toBe('INVALID_JSON');
    expect(code('"x"')).toBe('INVALID_JSON');
  });
  it('rejects unknown type', () => {
    expect(code('{"type":"zap"}')).toBe('UNKNOWN_TYPE');
  });
  it('rejects invalid topic', () => {
    expect(code('{"type":"publish","topic":"cats"}')).toBe('INVALID_TOPIC');
    expect(code('{"type":"subscribe","topic":"cats"}')).toBe('INVALID_TOPIC');
  });
  it('rejects invalid fields naming the field', () => {
    const r = parseClientMessage(pub({ priority: 'low' }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe('INVALID_FIELD');
      expect(r.message).toContain('priority');
    }
    expect(code(pub({ author: '   ' }))).toBe('INVALID_FIELD');
    expect(code(pub({ author: 42 }))).toBe('INVALID_FIELD');
    expect(code(pub({ title: '   ' }))).toBe('INVALID_FIELD');
    expect(code(pub({ body: 5 }))).toBe('INVALID_FIELD');
  });
  it('trims author, title, and body', () => {
    const r = parseClientMessage(pub({ author: '  alice  ', title: '  hi  ', body: ' yo ' }));
    expect(r.ok && r.message.type === 'publish' && [r.message.author, r.message.title, r.message.body]).toEqual([
      'alice',
      'hi',
      'yo',
    ]);
  });
  it('checks author boundaries 1, 24, 25', () => {
    expect(code(pub({ author: 'a' }))).toBe('OK');
    expect(code(pub({ author: 'a'.repeat(24) }))).toBe('OK');
    expect(code(pub({ author: 'a'.repeat(25) }))).toBe('INVALID_FIELD');
  });
  it('checks title boundaries 1, 80, 81', () => {
    expect(code(pub({ title: 'a' }))).toBe('OK');
    expect(code(pub({ title: 'a'.repeat(80) }))).toBe('OK');
    expect(code(pub({ title: 'a'.repeat(81) }))).toBe('INVALID_FIELD');
  });
  it('checks body boundaries', () => {
    expect(code(pub({ body: 'a'.repeat(500) }))).toBe('OK');
    expect(code(pub({ body: 'a'.repeat(501) }))).toBe('INVALID_FIELD');
  });
  it('strips extra fields', () => {
    const r = parseClientMessage(pub({ evil: 1 }));
    expect(r.ok && Object.keys(r.message).sort()).toEqual(['author', 'body', 'priority', 'title', 'topic', 'type']);
  });
});
