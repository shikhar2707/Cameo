import type { Server } from 'socket.io';
import {
  applyAction,
  createGame,
  forfeitPlayer,
  getLegalActions,
  getPlayerView,
  isError,
  REACTION_MS,
  MIN_PLAYERS,
  MAX_PLAYERS,
} from '@cameo/shared';
import type { Action, GameState, PowerRank, RevealPayload } from '@cameo/shared';
import { nanoid } from 'nanoid';
import type { Room, Member } from './rooms';
import { connectedMembers, toLobbyView } from './rooms';

export class GameManager {
  constructor(private io: Server) {}

  // ---- Broadcasting ----

  broadcastLobby(room: Room): void {
    this.io.to(room.code).emit('room:update', toLobbyView(room));
  }

  broadcastGame(room: Room): void {
    if (!room.state) return;
    for (const member of room.members.values()) {
      if (!member.socketId) continue;
      this.io.to(member.socketId).emit('game:view', getPlayerView(room.state, member.userId));
    }
  }

  broadcast(room: Room): void {
    if (room.phase === 'in_game') this.broadcastGame(room);
    else this.broadcastLobby(room);
  }

  emitError(socketId: string, message: string): void {
    this.io.to(socketId).emit('game:error', { message });
  }

  // ---- Game lifecycle ----

  startGame(room: Room, requesterId: string): void {
    if (requesterId !== room.hostId) return;
    const players = connectedMembers(room);
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) return;

    const startingPlayerId =
      room.lastWinnerId && players.some((p) => p.userId === room.lastWinnerId)
        ? room.lastWinnerId
        : players[Math.floor(Math.random() * players.length)].userId;

    room.state = createGame({
      players: players.map((p) => ({ id: p.userId, name: p.name })),
      seed: nanoid(16),
      wrongCameoPenalty: room.settings.wrongCameoPenalty,
      startingPlayerId,
    });
    room.phase = 'in_game';
    this.broadcastLobby(room); // flip clients to game screen
    this.broadcastGame(room);
  }

  setSettings(room: Room, requesterId: string, settings: { wrongCameoPenalty: boolean }): void {
    if (requesterId !== room.hostId || room.phase !== 'lobby') return;
    room.settings.wrongCameoPenalty = !!settings.wrongCameoPenalty;
    this.broadcastLobby(room);
  }

  nextRound(room: Room, requesterId: string): void {
    if (requesterId !== room.hostId) return;
    if (!room.state || room.state.phase !== 'SHOWDOWN') return;
    room.phase = 'lobby';
    room.state = null;
    if (room.reactionTimer) {
      clearTimeout(room.reactionTimer);
      room.reactionTimer = null;
    }
    this.broadcastLobby(room);
  }

  // ---- Actions ----

  handleAction(room: Room, userId: string, socketId: string, raw: Partial<Action>): void {
    if (!room.state || room.phase !== 'in_game') return;

    const action = { ...raw, playerId: userId } as Action;
    const legal = getLegalActions(room.state, userId);
    if (!('type' in action) || !legal.includes(action.type)) {
      this.emitError(socketId, `Action not allowed right now`);
      return;
    }

    const prevPhase = room.state.phase;
    const result = applyAction(room.state, action);
    if (isError(result)) {
      this.emitError(socketId, result.error);
      return;
    }
    room.state = result;

    this.forwardReveal(room, result);
    this.syncReactionTimer(room);
    this.handleRoundEnd(room, prevPhase);
    this.broadcastGame(room);
  }

  private forwardReveal(room: Room, state: GameState): void {
    if (!state.pendingReveal) return;
    const target = room.members.get(state.pendingReveal.toPlayerId);
    if (!target?.socketId) return;
    const power = state.pendingReveal.reveals.some((r) => r.ownerId !== state.pendingReveal!.toPlayerId)
      ? 'Q'
      : 'J';
    const payload: RevealPayload = {
      power: power as 'J' | 'Q',
      reveals: state.pendingReveal.reveals.map((r) => ({
        ownerId: r.ownerId,
        ownerName: room.members.get(r.ownerId)?.name ?? 'Unknown',
        slot: r.slot,
        card: { id: r.card.id, rank: r.card.rank, suit: r.card.suit },
      })),
    };
    this.io.to(target.socketId).emit('game:reveal', payload);
  }

  /** Schedule / cancel the 5s reaction close based on current state. */
  private syncReactionTimer(room: Room): void {
    if (room.state?.reaction) {
      if (!room.reactionTimer) {
        const delay = Math.max(0, room.state.reaction.endsAt - Date.now());
        room.reactionTimer = setTimeout(() => this.closeReaction(room), delay);
      }
    } else if (room.reactionTimer) {
      clearTimeout(room.reactionTimer);
      room.reactionTimer = null;
    }
  }

  private closeReaction(room: Room): void {
    room.reactionTimer = null;
    if (!room.state || !room.state.reaction) return;
    const prevPhase = room.state.phase;
    const result = applyAction(room.state, { type: 'CLOSE_REACTION' });
    if (isError(result)) return;
    room.state = result;
    this.syncReactionTimer(room);
    this.handleRoundEnd(room, prevPhase);
    this.broadcastGame(room);
  }

  private handleRoundEnd(room: Room, prevPhase: string): void {
    if (!room.state) return;
    if (room.state.phase === 'SHOWDOWN' && prevPhase !== 'SHOWDOWN') {
      const winners = room.state.showdown?.winnerIds ?? [];
      for (const id of winners) {
        room.wins.set(id, (room.wins.get(id) ?? 0) + 1);
      }
      room.lastWinnerId = winners[0] ?? room.lastWinnerId;
    }
  }

  // ---- Disconnect ----

  handleDisconnect(room: Room, userId: string): void {
    const member = room.members.get(userId);
    if (member) {
      member.connected = false;
      member.socketId = null;
    }

    if (room.phase === 'in_game' && room.state && room.state.phase !== 'SHOWDOWN') {
      const prevPhase = room.state.phase;
      room.state = forfeitPlayer(room.state, userId);
      this.syncReactionTimer(room);
      this.handleRoundEnd(room, prevPhase);
      this.broadcastGame(room);
    } else {
      // Reassign host if the host left the lobby.
      if (userId === room.hostId) {
        const next = connectedMembers(room)[0];
        if (next) room.hostId = next.userId;
      }
      this.broadcastLobby(room);
    }
  }
}
