import { nanoid } from 'nanoid';
import db from './db';

export interface Session {
  token: string;
  userId: string;
  username: string;
}

export function createSession(rawUsername: string): Session {
  const username = rawUsername.trim().slice(0, 20) || 'Guest';
  const token = nanoid(24);
  const userId = nanoid(10);
  db.prepare(
    'INSERT INTO sessions (token, user_id, username, created_at) VALUES (?, ?, ?, ?)',
  ).run(token, userId, username, Date.now());
  return { token, userId, username };
}

export function getSession(token: string): Session | null {
  if (!token) return null;
  const row = db
    .prepare('SELECT token, user_id, username FROM sessions WHERE token = ?')
    .get(token) as { token: string; user_id: string; username: string } | undefined;
  if (!row) return null;
  return { token: row.token, userId: row.user_id, username: row.username };
}
