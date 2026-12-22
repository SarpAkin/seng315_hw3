import crypto from 'node:crypto';
import { TOPICS } from '@pubsub/shared';
import type { Topic, UserProfile } from '@pubsub/shared';
import { hashPassword, verifyPassword } from '../auth';
import type { SqliteDatabase } from './database';

export class DuplicateUsernameError extends Error {
  constructor(username: string) {
    super(`Username "${username}" is already taken`);
    this.name = 'DuplicateUsernameError';
  }
}

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
}

const toProfile = (row: UserRow): UserProfile => ({
  id: row.id,
  username: row.username,
  createdAt: row.created_at,
});

export class UserRepository {
  private readonly insertUserStmt;
  private readonly findByUsernameStmt;
  private readonly findByIdStmt;
  private readonly insertSubStmt;
  private readonly deleteSubStmt;
  private readonly deleteAllSubsStmt;
  private readonly selectSubsStmt;
  private readonly createUserTx;
  private readonly setSubsTx;

  constructor(db: SqliteDatabase) {
    this.insertUserStmt = db.prepare(`
      INSERT INTO users (id, username, password_hash, created_at)
      VALUES (@id, @username, @passwordHash, @createdAt)
    `);
    this.findByUsernameStmt = db.prepare(`
      SELECT id, username, password_hash, created_at
      FROM users
      WHERE username = ?
    `);
    this.findByIdStmt = db.prepare(`
      SELECT id, username, password_hash, created_at
      FROM users
      WHERE id = ?
    `);
    this.insertSubStmt = db.prepare(`
      INSERT OR IGNORE INTO subscriptions (user_id, topic)
      VALUES (?, ?)
    `);
    this.deleteSubStmt = db.prepare(`
      DELETE FROM subscriptions
      WHERE user_id = ? AND topic = ?
    `);
    this.deleteAllSubsStmt = db.prepare(`
      DELETE FROM subscriptions
      WHERE user_id = ?
    `);
    this.selectSubsStmt = db.prepare(`
      SELECT topic
      FROM subscriptions
      WHERE user_id = ?
    `);

    this.createUserTx = db.transaction(
      (user: { id: string; username: string; passwordHash: string; createdAt: string }, topics: Topic[]) => {
        this.insertUserStmt.run(user);
        for (const topic of topics) {
          this.insertSubStmt.run(user.id, topic);
        }
      },
    );

    this.setSubsTx = db.transaction((userId: string, topics: Topic[]) => {
      this.deleteAllSubsStmt.run(userId);
      for (const topic of topics) {
        this.insertSubStmt.run(userId, topic);
      }
    });
  }

  createUser(username: string, password: string, initialTopics: Topic[] = []): UserProfile {
    const trimmed = username.trim();
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);
    const uniqueTopics = [...new Set(initialTopics)];

    try {
      this.createUserTx({ id, username: trimmed, passwordHash, createdAt }, uniqueTopics);
    } catch (err) {
      if (err instanceof Error && 'code' in err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new DuplicateUsernameError(trimmed);
      }
      throw err;
    }

    return { id, username: trimmed, createdAt };
  }

  verifyCredentials(username: string, password: string): UserProfile | null {
    const row = this.findByUsernameStmt.get(username.trim()) as UserRow | undefined;
    if (!row) return null;
    if (!verifyPassword(password, row.password_hash)) return null;
    return toProfile(row);
  }

  findById(id: string): UserProfile | null {
    const row = this.findByIdStmt.get(id) as UserRow | undefined;
    return row ? toProfile(row) : null;
  }

  findByUsername(username: string): UserProfile | null {
    const row = this.findByUsernameStmt.get(username.trim()) as UserRow | undefined;
    return row ? toProfile(row) : null;
  }

  getSubscriptions(userId: string): Topic[] {
    const rows = this.selectSubsStmt.all(userId) as { topic: Topic }[];
    const subSet = new Set(rows.map((r) => r.topic));
    return TOPICS.filter((t) => subSet.has(t));
  }

  addSubscription(userId: string, topic: Topic): void {
    this.insertSubStmt.run(userId, topic);
  }

  removeSubscription(userId: string, topic: Topic): void {
    this.deleteSubStmt.run(userId, topic);
  }

  setSubscriptions(userId: string, topics: Topic[]): void {
    this.setSubsTx(userId, [...new Set(topics)]);
  }
}
