import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { Action } from '@cameo/shared';
import { MAX_PLAYERS } from '@cameo/shared';
import { createSession, getSession } from './auth';
import {
  addMember,
  createRoom,
  getRoom,
  toLobbyView,
  type Room,
} from './rooms';
import { GameManager } from './gameManager';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_URL = process.env.CLIENT_URL ?? 'http://localhost:5173';

const app = express();
app.use(cors({ origin: CLIENT_URL, credentials: true }));
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Guest login: exchange a username for a session token.
app.post('/api/login', (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  if (!username) return res.status(400).json({ error: 'Username required' });
  const session = createSession(username);
  res.json(session);
});

// Check whether a room exists (for the join screen / shareable link).
app.get('/api/rooms/:code', (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json({ code: room.code, phase: room.phase, players: room.members.size });
});

// Serve the built client in production (npm run build).
const clientDist = path.join(currentDir, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_URL, methods: ['GET', 'POST'] },
});

const manager = new GameManager(io);

// Authenticate every socket via its session token.
io.use((socket, next) => {
  const token = String(socket.handshake.auth?.token ?? '');
  const session = getSession(token);
  if (!session) return next(new Error('unauthorized'));
  socket.data.userId = session.userId;
  socket.data.username = session.username;
  next();
});

function joinSocketToRoom(socket: import('socket.io').Socket, room: Room): void {
  socket.data.roomCode = room.code;
  socket.join(room.code);
}

io.on('connection', (socket) => {
  const userId = socket.data.userId as string;
  const username = socket.data.username as string;

  socket.on('room:create', (_payload, cb?: (r: unknown) => void) => {
    const room = createRoom({ userId, name: username });
    addMember(room, { userId, name: username, socketId: socket.id });
    joinSocketToRoom(socket, room);
    cb?.({ ok: true, code: room.code });
    manager.broadcastLobby(room);
  });

  socket.on('room:join', (payload: { code?: string }, cb?: (r: unknown) => void) => {
    const code = String(payload?.code ?? '').toUpperCase();
    const room = getRoom(code);
    if (!room) return cb?.({ ok: false, error: 'Room not found' });
    if (room.phase === 'in_game' && !room.members.has(userId)) {
      return cb?.({ ok: false, error: 'Game already in progress' });
    }
    if (!room.members.has(userId) && room.members.size >= MAX_PLAYERS) {
      return cb?.({ ok: false, error: 'Room is full' });
    }
    addMember(room, { userId, name: username, socketId: socket.id });
    joinSocketToRoom(socket, room);
    cb?.({ ok: true, code: room.code });
    manager.broadcast(room);
  });

  socket.on('room:setSettings', (payload: { wrongCameoPenalty: boolean }) => {
    const room = getRoom(socket.data.roomCode ?? '');
    if (room) manager.setSettings(room, userId, payload);
  });

  socket.on('game:start', () => {
    const room = getRoom(socket.data.roomCode ?? '');
    if (room) manager.startGame(room, userId);
  });

  socket.on('game:action', (payload: { action: Partial<Action> }) => {
    const room = getRoom(socket.data.roomCode ?? '');
    if (room) manager.handleAction(room, userId, socket.id, payload?.action ?? {});
  });

  socket.on('game:next', () => {
    const room = getRoom(socket.data.roomCode ?? '');
    if (room) manager.nextRound(room, userId);
  });

  socket.on('room:leave', () => {
    const room = getRoom(socket.data.roomCode ?? '');
    if (room) {
      socket.leave(room.code);
      manager.handleDisconnect(room, userId);
      socket.data.roomCode = undefined;
    }
  });

  socket.on('disconnect', () => {
    const room = getRoom(socket.data.roomCode ?? '');
    if (room) manager.handleDisconnect(room, userId);
  });
});

server.listen(PORT, () => {
  console.log(`[cameo] server listening on http://localhost:${PORT}`);
  console.log(`[cameo] allowing client origin ${CLIENT_URL}`);
});
