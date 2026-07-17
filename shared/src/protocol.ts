// Socket protocol / lobby types shared between server and client.

export interface LobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
}

export interface LobbyView {
  code: string;
  hostId: string;
  phase: 'lobby' | 'in_game';
  players: LobbyPlayer[];
  settings: { wrongCameoPenalty: boolean };
  canStart: boolean;
  minPlayers: number;
  maxPlayers: number;
  wins: { id: string; name: string; wins: number }[];
}

export interface RevealPayload {
  reveals: { ownerId: string; ownerName: string; slot: number; card: { id: string; rank: string; suit: string } }[];
  power: 'J' | 'Q';
}
