// Core domain types for Cameo. Shared verbatim between the pure engine,
// the authoritative server, and the React client.

export type Suit = 'S' | 'H' | 'D' | 'C' | 'NONE';

export type Rank =
  | 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10'
  | 'J' | 'Q' | 'K' | 'JOKER';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
}

export type Phase = 'PEEK' | 'PLAYING' | 'SHOWDOWN';

export type TurnStep = 'PICK' | 'RESOLVE' | 'REACTION' | 'POWER_TARGET' | 'CAMEO_OPT';

export type PickSource = 'draw' | 'discard';

export type PowerRank = 'J' | 'Q' | 'K';

export interface Player {
  id: string;
  name: string;
  hand: Card[];
  /** Slot indices peeked during the setup peek phase. */
  peekedSlots: number[];
  peekDone: boolean;
  /** Card ids this player has legitimately seen (peek / draw / J power). */
  seen: string[];
  connected: boolean;
  forfeited: boolean;
}

export interface PendingPick {
  card: Card;
  source: PickSource;
}

export interface TurnState {
  playerId: string;
  step: TurnStep;
  pendingPick: PendingPick | null;
  pendingPower: PowerRank | null;
}

export interface ReactionWindow {
  rank: Rank;
  placedById: string;
  eligiblePlayerIds: string[];
  reactedById: string | null;
  startedAt: number;
  endsAt: number;
}

export interface CameoState {
  callerId: string;
  callerName: string;
}

/** A private reveal produced by an action, to be forwarded only to `toPlayerId`. */
export interface PendingReveal {
  toPlayerId: string;
  reveals: { ownerId: string; slot: number; card: Card }[];
}

export interface GameConfig {
  players: { id: string; name: string }[];
  seed: string;
  wrongCameoPenalty: boolean;
  startingPlayerId: string;
}

export interface GameState {
  seed: string;
  shuffleCount: number;
  round: number;
  config: { wrongCameoPenalty: boolean };
  players: Player[];
  drawPile: Card[];
  discardPile: Card[];
  phase: Phase;
  turnIndex: number;
  startingPlayerId: string;
  turn: TurnState | null;
  reaction: ReactionWindow | null;
  cameo: CameoState | null;
  cameoUsed: boolean;
  pendingReveal: PendingReveal | null;
  showdown: ShowdownResult | null;
  log: string[];
}

export type Action =
  | { type: 'PEEK'; playerId: string; slot: number }
  | { type: 'PEEK_COMPLETE'; playerId: string }
  | { type: 'PICK'; playerId: string; source: PickSource }
  | { type: 'REPLACE'; playerId: string; slot: number }
  | { type: 'REJECT'; playerId: string }
  | { type: 'MATCH'; playerId: string; slots: number[] }
  | { type: 'POWER'; playerId: string }
  | {
      type: 'POWER_TARGET';
      playerId: string;
      ownSlot?: number;
      targetPlayerId?: string;
      targetSlot?: number;
    }
  | { type: 'REACT'; playerId: string; slot: number; timestamp?: number }
  | { type: 'CLOSE_REACTION' }
  | { type: 'CALL_CAMEO'; playerId: string }
  | { type: 'END_TURN'; playerId: string };

export type ActionType = Action['type'];

export interface GameError {
  error: string;
}

// ---- Redacted client-facing view types ----

export interface CardView {
  id: string;
  rank: Rank;
  suit: Suit;
}

export interface HandSlotView {
  known: boolean;
  card?: CardView;
}

export interface OpponentView {
  id: string;
  name: string;
  handCount: number;
  connected: boolean;
  forfeited: boolean;
  isCurrent: boolean;
  isCameoCaller: boolean;
}

export interface ReactionView {
  rank: Rank;
  endsAt: number;
  canReact: boolean;
  alreadyReacted: boolean;
}

export interface PeekView {
  done: boolean;
  remaining: number;
  revealed: { slot: number; card: CardView }[];
}

export interface ShowdownPlayerResult {
  id: string;
  name: string;
  hand: CardView[];
  total: number;
  penalty: number;
  finalTotal: number;
  forfeited: boolean;
  winner: boolean;
}

export interface ShowdownResult {
  players: ShowdownPlayerResult[];
  winnerIds: string[];
}

export interface PlayerView {
  you: {
    id: string;
    name: string;
    hand: HandSlotView[];
    knownTotal: number;
    unknownCount: number;
    isCurrent: boolean;
    isCameoCaller: boolean;
  };
  opponents: OpponentView[];
  drawCount: number;
  discardTop: CardView | null;
  discardCount: number;
  phase: Phase;
  round: number;
  currentPlayerId: string | null;
  turnStep: TurnStep | null;
  pendingPower: PowerRank | null;
  pendingPick: { card: CardView; source: PickSource } | null;
  reaction: ReactionView | null;
  cameo: { callerId: string; callerName: string } | null;
  cameoUsed: boolean;
  cameoAvailableToYou: boolean;
  peek: PeekView | null;
  legalActions: ActionType[];
  config: { wrongCameoPenalty: boolean };
  showdown: ShowdownResult | null;
}
