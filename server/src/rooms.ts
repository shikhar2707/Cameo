import { customAlphabet } from 'nanoid';
import type { GameState } from '@cameo/shared';
import { MIN_PLAYERS, MAX_PLAYERS } from '@cameo/shared';
import type { LobbyView } from '@cameo/shared';
import db from './db';

const genCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);

export interface Member {
  userId: string;
  name: string;
  connected: boolean;
  socketId: string | null;
}

export interface Room {
  code: string;
  hostId: string;
  settings: { wrongCameoPenalty: boolean };
  members: Map<string, Member>;
  /** Seating / join order. */
  order: string[];
  phase: 'lobby' | 'in_game';
  state: GameState | null;
  reactionTimer: ReturnType<typeof setTimeout> | null;
  wins: Map<string, number>;
  lastWinnerId: string | null;
}

const rooms = new Map<string, Room>();

export function createRoom(host: { userId: string; name: string }): Room {
  let code = genCode();
  while (rooms.has(code)) code = genCode();
  const room: Room = {
    code,
    hostId: host.userId,
    settings: { wrongCameoPenalty: false },
    members: new Map(),
    order: [],
    phase: 'lobby',
    state: null,
    reactionTimer: null,
    wins: new Map(),
    lastWinnerId: null,
  };
  rooms.set(code, room);
  db.prepare(
    'INSERT OR REPLACE INTO rooms (code, host_id, settings, created_at) VALUES (?, ?, ?, ?)',
  ).run(code, host.userId, JSON.stringify(room.settings), Date.now());
  return room;
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

export function addMember(
  room: Room,
  member: { userId: string; name: string; socketId: string },
): void {
  const existing = room.members.get(member.userId);
  if (existing) {
    existing.connected = true;
    existing.socketId = member.socketId;
    existing.name = member.name;
    return;
  }
  if (!room.order.includes(member.userId)) room.order.push(member.userId);
  room.members.set(member.userId, {
    userId: member.userId,
    name: member.name,
    connected: true,
    socketId: member.socketId,
  });
  if (!room.wins.has(member.userId)) room.wins.set(member.userId, 0);
}

export function connectedMembers(room: Room): Member[] {
  return room.order
    .map((id) => room.members.get(id))
    .filter((m): m is Member => !!m && m.connected);
}

export function deleteRoom(code: string): void {
  const room = rooms.get(code);
  if (room?.reactionTimer) clearTimeout(room.reactionTimer);
  rooms.delete(code);
  db.prepare('DELETE FROM rooms WHERE code = ?').run(code);
}

export function toLobbyView(room: Room): LobbyView {
  const players = room.order
    .map((id) => room.members.get(id))
    .filter((m): m is Member => !!m)
    .map((m) => ({
      id: m.userId,
      name: m.name,
      isHost: m.userId === room.hostId,
      connected: m.connected,
    }));
  const connectedCount = players.filter((p) => p.connected).length;
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    players,
    settings: room.settings,
    canStart: connectedCount >= MIN_PLAYERS && connectedCount <= MAX_PLAYERS,
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    wins: room.order
      .map((id) => room.members.get(id))
      .filter((m): m is Member => !!m)
      .map((m) => ({ id: m.userId, name: m.name, wins: room.wins.get(m.userId) ?? 0 })),
  };
}
