import { computeHandTotal, createDeck } from './cards';
import { rngFromSeed, shuffle } from './rng';
import type {
  Action,
  ActionType,
  Card,
  CardView,
  GameConfig,
  GameError,
  GameState,
  HandSlotView,
  PlayerView,
  Player,
  PowerRank,
  ShowdownResult,
} from './types';

export const HAND_SIZE = 5;
export const REACTION_MS = 5000;
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const WRONG_CAMEO_PENALTY = 5;

const POWER_RANKS: PowerRank[] = ['J', 'Q', 'K'];

export function isError(x: unknown): x is GameError {
  return typeof x === 'object' && x !== null && 'error' in x;
}

function err(msg: string): GameError {
  return { error: msg };
}

function clone<T>(x: T): T {
  return structuredClone(x);
}

function getPlayer(state: GameState, id: string): Player | undefined {
  return state.players.find((p) => p.id === id);
}

function activePlayer(state: GameState): Player | undefined {
  if (!state.turn) return undefined;
  return getPlayer(state, state.turn.playerId);
}

function addSeen(player: Player, cardId: string): void {
  if (!player.seen.includes(cardId)) player.seen.push(cardId);
}

function removeSeen(player: Player, cardId: string): void {
  player.seen = player.seen.filter((id) => id !== cardId);
}

function toCardView(card: Card): CardView {
  return { id: card.id, rank: card.rank, suit: card.suit };
}

// ---------------------------------------------------------------------------
// Game creation
// ---------------------------------------------------------------------------

export function createGame(config: GameConfig): GameState {
  if (config.players.length < MIN_PLAYERS || config.players.length > MAX_PLAYERS) {
    throw new Error(`Cameo requires ${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  }
  const deck = createDeck(config.seed);
  const players: Player[] = config.players.map((p) => ({
    id: p.id,
    name: p.name,
    hand: [],
    peekedSlots: [],
    peekDone: false,
    seen: [],
    connected: true,
    forfeited: false,
  }));

  // Round-robin deal of HAND_SIZE cards each.
  let cursor = 0;
  for (let round = 0; round < HAND_SIZE; round++) {
    for (const player of players) {
      player.hand.push(deck[cursor++]);
    }
  }

  const discardPile: Card[] = [deck[cursor++]];
  const drawPile: Card[] = deck.slice(cursor);

  const startIndex = Math.max(
    0,
    players.findIndex((p) => p.id === config.startingPlayerId),
  );

  return {
    seed: config.seed,
    shuffleCount: 0,
    round: 1,
    config: { wrongCameoPenalty: config.wrongCameoPenalty },
    players,
    drawPile,
    discardPile,
    phase: 'PEEK',
    turnIndex: startIndex,
    startingPlayerId: config.startingPlayerId,
    turn: null,
    reaction: null,
    cameo: null,
    cameoUsed: false,
    pendingReveal: null,
    showdown: null,
    log: [],
  };
}

// ---------------------------------------------------------------------------
// Turn / phase helpers
// ---------------------------------------------------------------------------

function reshuffleIfNeeded(state: GameState): void {
  if (state.drawPile.length > 0) return;
  if (state.discardPile.length <= 1) return;
  const top = state.discardPile[state.discardPile.length - 1];
  const rest = state.discardPile.slice(0, -1);
  state.discardPile = [top];
  state.drawPile = shuffle(rest, rngFromSeed(`${state.seed}:${state.shuffleCount}`));
  state.shuffleCount += 1;
}

function placeOnDiscard(state: GameState, card: Card): void {
  state.discardPile.push(card);
}

function eligibleReactors(state: GameState, rank: string, placedById: string): string[] {
  return state.players
    .filter(
      (p) =>
        !p.forfeited &&
        p.id !== placedById &&
        p.hand.some((c) => c.rank === rank),
    )
    .map((p) => p.id);
}

/**
 * After a face-up placement, either open a reaction window (if anyone is
 * eligible) or proceed straight to the next sub-step.
 */
function afterPlacement(state: GameState, rank: string, pendingPower: PowerRank | null): void {
  const active = activePlayer(state)!;
  state.turn!.pendingPower = pendingPower;
  const eligible = eligibleReactors(state, rank, active.id);
  if (eligible.length > 0) {
    const now = Date.now();
    state.reaction = {
      rank: rank as Card['rank'],
      placedById: active.id,
      eligiblePlayerIds: eligible,
      reactedById: null,
      startedAt: now,
      endsAt: now + REACTION_MS,
    };
    state.turn!.step = 'REACTION';
  } else {
    proceedAfterReaction(state);
  }
}

function proceedAfterReaction(state: GameState): void {
  state.reaction = null;
  if (state.turn!.pendingPower) {
    state.turn!.step = 'POWER_TARGET';
  } else {
    enterCameoOpt(state);
  }
}

/** Enter the end-of-turn Cameo option, auto-calling Cameo if hand is empty. */
function enterCameoOpt(state: GameState): void {
  const active = activePlayer(state)!;
  state.turn!.step = 'CAMEO_OPT';
  if (active.hand.length === 0) {
    if (!state.cameoUsed) {
      callCameo(state, active.id);
    } else {
      advanceTurn(state);
    }
  }
}

function callCameo(state: GameState, playerId: string): void {
  const player = getPlayer(state, playerId)!;
  state.cameo = { callerId: playerId, callerName: player.name };
  state.cameoUsed = true;
  state.log.push(`${player.name} called Cameo!`);
  advanceTurn(state);
}

function nextActiveIndex(state: GameState): number {
  const n = state.players.length;
  let i = state.turnIndex;
  for (let k = 0; k < n; k++) {
    i = (i + 1) % n;
    if (!state.players[i].forfeited) return i;
  }
  return state.turnIndex;
}

function advanceTurn(state: GameState): void {
  const nextIdx = nextActiveIndex(state);
  if (state.cameo && state.players[nextIdx].id === state.cameo.callerId) {
    endRound(state);
    return;
  }
  state.turnIndex = nextIdx;
  state.turn = {
    playerId: state.players[nextIdx].id,
    step: 'PICK',
    pendingPick: null,
    pendingPower: null,
  };
}

function endRound(state: GameState): void {
  state.phase = 'SHOWDOWN';
  state.turn = null;
  state.reaction = null;
  state.showdown = computeShowdown(state);
  state.log.push('Showdown!');
}

export function computeShowdown(state: GameState): ShowdownResult {
  const active = state.players.filter((p) => !p.forfeited);
  const rawTotals = new Map<string, number>();
  for (const p of active) rawTotals.set(p.id, computeHandTotal(p.hand));
  const minRaw = active.length
    ? Math.min(...active.map((p) => rawTotals.get(p.id)!))
    : 0;

  const results = state.players.map((p) => {
    const total = rawTotals.get(p.id) ?? computeHandTotal(p.hand);
    let penalty = 0;
    if (
      state.config.wrongCameoPenalty &&
      state.cameo &&
      p.id === state.cameo.callerId &&
      !p.forfeited &&
      total > minRaw
    ) {
      penalty = WRONG_CAMEO_PENALTY;
    }
    return {
      id: p.id,
      name: p.name,
      hand: p.hand.map(toCardView),
      total,
      penalty,
      finalTotal: total + penalty,
      forfeited: p.forfeited,
      winner: false,
    };
  });

  const contenders = results.filter((r) => !r.forfeited);
  const minFinal = contenders.length
    ? Math.min(...contenders.map((r) => r.finalTotal))
    : 0;
  const winnerIds = contenders
    .filter((r) => r.finalTotal === minFinal)
    .map((r) => r.id);
  for (const r of results) r.winner = winnerIds.includes(r.id);

  return { players: results, winnerIds };
}

// ---------------------------------------------------------------------------
// Legal actions
// ---------------------------------------------------------------------------

export function getLegalActions(state: GameState, playerId: string): ActionType[] {
  const player = getPlayer(state, playerId);
  if (!player || player.forfeited) return [];

  if (state.phase === 'PEEK') {
    if (player.peekDone) return [];
    const actions: ActionType[] = ['PEEK_COMPLETE'];
    if (player.peekedSlots.length < 2) actions.unshift('PEEK');
    return actions;
  }

  if (state.phase !== 'PLAYING' || !state.turn) return [];

  // Reaction window: only eligible non-active players may react.
  if (state.reaction) {
    if (
      playerId !== state.reaction.placedById &&
      !state.reaction.reactedById &&
      state.reaction.eligiblePlayerIds.includes(playerId)
    ) {
      return ['REACT'];
    }
    return [];
  }

  if (state.turn.playerId !== playerId) return [];

  switch (state.turn.step) {
    case 'PICK':
      return ['PICK'];
    case 'RESOLVE': {
      const pick = state.turn.pendingPick!;
      // MATCH is always offered: a declared match may misfire (memory/bluff).
      const actions: ActionType[] = ['REPLACE', 'REJECT', 'MATCH'];
      if (pick.source === 'draw' && POWER_RANKS.includes(pick.card.rank as PowerRank)) {
        actions.push('POWER');
      }
      return actions;
    }
    case 'POWER_TARGET':
      return ['POWER_TARGET'];
    case 'CAMEO_OPT': {
      const actions: ActionType[] = ['END_TURN'];
      if (!state.cameoUsed) actions.push('CALL_CAMEO');
      return actions;
    }
    default:
      return [];
  }
}

function ensureLegal(state: GameState, action: Action): GameError | null {
  if (!('playerId' in action)) return null; // CLOSE_REACTION is server-internal
  const legal = getLegalActions(state, action.playerId);
  if (!legal.includes(action.type)) {
    return err(`Illegal action ${action.type} for player ${action.playerId}`);
  }
  return null;
}

// ---------------------------------------------------------------------------
// applyAction
// ---------------------------------------------------------------------------

export function applyAction(prev: GameState, action: Action): GameState | GameError {
  const state = clone(prev);
  state.pendingReveal = null;

  // CLOSE_REACTION is a server-internal action and skips legality by player.
  if (action.type === 'CLOSE_REACTION') {
    if (!state.reaction || !state.turn) return err('No reaction window open');
    proceedAfterReaction(state);
    return state;
  }

  const legalErr = ensureLegal(state, action);
  if (legalErr) return legalErr;

  switch (action.type) {
    case 'PEEK': {
      const player = getPlayer(state, action.playerId)!;
      if (action.slot < 0 || action.slot >= player.hand.length) {
        return err('Invalid peek slot');
      }
      if (player.peekedSlots.includes(action.slot)) return err('Slot already peeked');
      player.peekedSlots.push(action.slot);
      addSeen(player, player.hand[action.slot].id);
      return state;
    }

    case 'PEEK_COMPLETE': {
      const player = getPlayer(state, action.playerId)!;
      player.peekDone = true;
      if (state.players.every((p) => p.peekDone || p.forfeited)) {
        state.phase = 'PLAYING';
        const startIdx = Math.max(
          0,
          state.players.findIndex((p) => p.id === state.startingPlayerId && !p.forfeited),
        );
        state.turnIndex = startIdx;
        // If starting player forfeited, advance to next.
        if (state.players[startIdx].forfeited) {
          advanceTurn(state);
        } else {
          state.turn = {
            playerId: state.players[startIdx].id,
            step: 'PICK',
            pendingPick: null,
            pendingPower: null,
          };
        }
      }
      return state;
    }

    case 'PICK': {
      const player = activePlayer(state)!;
      if (action.source === 'discard') {
        if (state.discardPile.length === 0) return err('Discard pile empty');
        const card = state.discardPile.pop()!;
        state.turn!.pendingPick = { card, source: 'discard' };
      } else {
        reshuffleIfNeeded(state);
        if (state.drawPile.length === 0) return err('Draw pile empty');
        const card = state.drawPile.pop()!;
        state.turn!.pendingPick = { card, source: 'draw' };
      }
      // The active player sees the card they picked.
      addSeen(player, state.turn!.pendingPick.card.id);
      state.turn!.step = 'RESOLVE';
      return state;
    }

    case 'REPLACE': {
      const player = activePlayer(state)!;
      const pick = state.turn!.pendingPick!;
      if (action.slot < 0 || action.slot >= player.hand.length) {
        return err('Invalid replace slot');
      }
      const removed = player.hand[action.slot];
      player.hand[action.slot] = pick.card;
      addSeen(player, pick.card.id);
      removeSeen(player, removed.id);
      state.turn!.pendingPick = null;
      placeOnDiscard(state, removed);
      afterPlacement(state, removed.rank, null);
      return state;
    }

    case 'REJECT': {
      const pick = state.turn!.pendingPick!;
      state.turn!.pendingPick = null;
      placeOnDiscard(state, pick.card);
      afterPlacement(state, pick.card.rank, null);
      return state;
    }

    case 'MATCH': {
      const player = activePlayer(state)!;
      const pick = state.turn!.pendingPick!;
      const slots = [...new Set(action.slots)];
      if (slots.length === 0) return err('Match requires at least one hand card');
      if (slots.some((s) => s < 0 || s >= player.hand.length)) {
        return err('Invalid match slot');
      }
      const allMatch = slots.every((s) => player.hand[s].rank === pick.card.rank);
      if (allMatch) {
        const discarded = slots.map((s) => player.hand[s]);
        player.hand = player.hand.filter((_, i) => !slots.includes(i));
        for (const c of discarded) {
          removeSeen(player, c.id);
          placeOnDiscard(state, c);
        }
        removeSeen(player, pick.card.id);
        placeOnDiscard(state, pick.card);
        state.turn!.pendingPick = null;
        state.log.push(`${player.name} matched ${pick.card.rank}`);
        afterPlacement(state, pick.card.rank, null);
      } else {
        // Misfire: keep hand, keep/add the picked card, no placement, no reaction.
        player.hand.push(pick.card);
        addSeen(player, pick.card.id);
        state.turn!.pendingPick = null;
        state.log.push(`${player.name} misfired a ${pick.card.rank} match`);
        enterCameoOpt(state);
      }
      return state;
    }

    case 'POWER': {
      const pick = state.turn!.pendingPick!;
      if (pick.source !== 'draw' || !POWER_RANKS.includes(pick.card.rank as PowerRank)) {
        return err('Power only available for J/Q/K drawn from the draw pile');
      }
      const power = pick.card.rank as PowerRank;
      state.turn!.pendingPick = null;
      placeOnDiscard(state, pick.card);
      afterPlacement(state, pick.card.rank, power);
      return state;
    }

    case 'POWER_TARGET': {
      const player = activePlayer(state)!;
      const power = state.turn!.pendingPower;
      if (!power) return err('No power pending');

      if (power === 'J') {
        if (action.ownSlot == null || action.ownSlot < 0 || action.ownSlot >= player.hand.length) {
          return err('J power requires a valid own slot');
        }
        const card = player.hand[action.ownSlot];
        addSeen(player, card.id);
        state.pendingReveal = {
          toPlayerId: player.id,
          reveals: [{ ownerId: player.id, slot: action.ownSlot, card }],
        };
      } else if (power === 'Q') {
        const target = action.targetPlayerId ? getPlayer(state, action.targetPlayerId) : undefined;
        if (!target || target.id === player.id) return err('Q power requires another player');
        if (action.targetSlot == null || action.targetSlot < 0 || action.targetSlot >= target.hand.length) {
          return err('Q power requires a valid target slot');
        }
        const card = target.hand[action.targetSlot];
        state.pendingReveal = {
          toPlayerId: player.id,
          reveals: [{ ownerId: target.id, slot: action.targetSlot, card }],
        };
      } else {
        // K: blind swap of one own slot with one other player's slot.
        const target = action.targetPlayerId ? getPlayer(state, action.targetPlayerId) : undefined;
        if (!target || target.id === player.id) return err('K power requires another player');
        if (action.ownSlot == null || action.ownSlot < 0 || action.ownSlot >= player.hand.length) {
          return err('K power requires a valid own slot');
        }
        if (action.targetSlot == null || action.targetSlot < 0 || action.targetSlot >= target.hand.length) {
          return err('K power requires a valid target slot');
        }
        const ownCard = player.hand[action.ownSlot];
        const targetCard = target.hand[action.targetSlot];
        player.hand[action.ownSlot] = targetCard;
        target.hand[action.targetSlot] = ownCard;
        // Blind swap: neither player knows the card they received.
        removeSeen(player, targetCard.id);
        removeSeen(target, ownCard.id);
        state.log.push(`${player.name} blind-swapped with ${target.name}`);
      }

      state.turn!.pendingPower = null;
      enterCameoOpt(state);
      return state;
    }

    case 'REACT': {
      if (!state.reaction) return err('No reaction window open');
      if (action.playerId === state.reaction.placedById) return err('Active player cannot react');
      if (!state.reaction.eligiblePlayerIds.includes(action.playerId)) {
        return err('Not eligible to react');
      }
      if (state.reaction.reactedById) return err('Reaction already claimed');
      const player = getPlayer(state, action.playerId)!;
      // slot < 0 means "any matching card"; the server picks the first match.
      let slot = action.slot;
      if (slot == null || slot < 0) {
        slot = player.hand.findIndex((c) => c.rank === state.reaction!.rank);
      }
      if (slot < 0 || slot >= player.hand.length) return err('Invalid reaction slot');
      if (player.hand[slot].rank !== state.reaction.rank) {
        return err('Reaction card rank mismatch');
      }
      const [card] = player.hand.splice(slot, 1);
      removeSeen(player, card.id);
      placeOnDiscard(state, card);
      state.reaction.reactedById = action.playerId;
      state.log.push(`${player.name} reacted with ${card.rank}`);
      return state;
    }

    case 'CALL_CAMEO': {
      if (state.cameoUsed) return err('Cameo already called this round');
      callCameo(state, action.playerId);
      return state;
    }

    case 'END_TURN': {
      advanceTurn(state);
      return state;
    }

    default:
      return err('Unknown action');
  }
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

export function getPlayerView(state: GameState, playerId: string): PlayerView {
  const you = getPlayer(state, playerId);
  const isShowdown = state.phase === 'SHOWDOWN';

  // Memory game: your own cards are never shown face-up during play. You only
  // glimpse them transiently while peeking (delivered via `peek.revealed`) and
  // at the showdown. Remembering them is the player's responsibility.
  const yourHand: HandSlotView[] = (you?.hand ?? []).map((card) =>
    isShowdown ? { known: true, card: toCardView(card) } : { known: false },
  );

  const knownCards = isShowdown ? (you?.hand ?? []) : [];
  const knownTotal = computeHandTotal(knownCards);
  const unknownCount = (you?.hand.length ?? 0) - knownCards.length;

  const opponents = state.players
    .filter((p) => p.id !== playerId)
    .map((p) => ({
      id: p.id,
      name: p.name,
      handCount: p.hand.length,
      connected: p.connected,
      forfeited: p.forfeited,
      isCurrent: state.turn?.playerId === p.id,
      isCameoCaller: state.cameo?.callerId === p.id,
    }));

  const discardTop =
    state.discardPile.length > 0
      ? toCardView(state.discardPile[state.discardPile.length - 1])
      : null;

  let reaction: PlayerView['reaction'] = null;
  if (state.reaction) {
    const canReact =
      playerId !== state.reaction.placedById &&
      !state.reaction.reactedById &&
      state.reaction.eligiblePlayerIds.includes(playerId);
    reaction = {
      rank: state.reaction.rank,
      endsAt: state.reaction.endsAt,
      canReact,
      alreadyReacted: state.reaction.reactedById === playerId,
    };
  }

  let peek: PlayerView['peek'] = null;
  if (state.phase === 'PEEK' && you) {
    peek = {
      done: you.peekDone,
      remaining: Math.max(0, 2 - you.peekedSlots.length),
      revealed: you.peekedSlots.map((slot) => ({
        slot,
        card: toCardView(you.hand[slot]),
      })),
    };
  }

  const isActive = state.turn?.playerId === playerId;
  const pendingPick =
    isActive && state.turn?.pendingPick
      ? {
          card: toCardView(state.turn.pendingPick.card),
          source: state.turn.pendingPick.source,
        }
      : null;

  const cameoAvailableToYou =
    state.phase === 'PLAYING' &&
    isActive &&
    state.turn?.step === 'CAMEO_OPT' &&
    !state.cameoUsed;

  return {
    you: {
      id: you?.id ?? playerId,
      name: you?.name ?? '',
      hand: yourHand,
      knownTotal,
      unknownCount,
      isCurrent: isActive,
      isCameoCaller: state.cameo?.callerId === playerId,
    },
    opponents,
    drawCount: state.drawPile.length,
    discardTop,
    discardCount: state.discardPile.length,
    phase: state.phase,
    round: state.round,
    currentPlayerId: state.turn?.playerId ?? null,
    turnStep: state.turn?.step ?? null,
    pendingPower: isActive ? (state.turn?.pendingPower ?? null) : null,
    pendingPick,
    reaction,
    cameo: state.cameo ? { callerId: state.cameo.callerId, callerName: state.cameo.callerName } : null,
    cameoUsed: state.cameoUsed,
    cameoAvailableToYou,
    peek,
    legalActions: getLegalActions(state, playerId),
    config: { wrongCameoPenalty: state.config.wrongCameoPenalty },
    showdown: state.showdown,
  };
}

export function shouldEndRound(state: GameState): boolean {
  return state.phase === 'SHOWDOWN';
}

/**
 * Handle a player leaving mid-round: mark them forfeited, drop them from the
 * current reaction window, skip their turn if it is active, and end the round
 * if too few players remain.
 */
export function forfeitPlayer(prev: GameState, playerId: string): GameState {
  const state = clone(prev);
  const player = getPlayer(state, playerId);
  if (!player || player.forfeited) return state;
  player.forfeited = true;
  player.connected = false;

  if (state.reaction) {
    state.reaction.eligiblePlayerIds = state.reaction.eligiblePlayerIds.filter(
      (id) => id !== playerId,
    );
  }

  if (state.phase === 'PLAYING' && state.turn && state.turn.playerId === playerId) {
    if (state.turn.pendingPick) {
      // Return the in-hand pick to the discard pile to preserve card count.
      placeOnDiscard(state, state.turn.pendingPick.card);
      state.turn.pendingPick = null;
    }
    state.turn.pendingPower = null;
    state.reaction = null;
    advanceTurn(state);
  }

  const activeCount = state.players.filter((p) => !p.forfeited).length;
  if (state.phase === 'PLAYING' && activeCount < MIN_PLAYERS) {
    endRound(state);
  }
  return state;
}

// ---------------------------------------------------------------------------
// Invariants (used by tests + optional server assertions)
// ---------------------------------------------------------------------------

export function countAllCards(state: GameState): number {
  let count = state.drawPile.length + state.discardPile.length;
  for (const p of state.players) count += p.hand.length;
  if (state.turn?.pendingPick) count += 1;
  return count;
}
