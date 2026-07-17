import { describe, it, expect } from 'vitest';
import { cardValue, computeHandTotal, createDeck } from './cards';
import {
  applyAction,
  computeShowdown,
  countAllCards,
  createGame,
  getLegalActions,
  getPlayerView,
  isError,
} from './engine';
import type { Card, GameState, Rank, Suit } from './types';

let idc = 0;
function c(rank: Rank, suit: Suit = 'S'): Card {
  return { id: `${rank}-${suit}-${idc++}`, rank, suit };
}

function mkState(hands: Card[][], over: Partial<GameState> = {}): GameState {
  const players = hands.map((h, i) => ({
    id: `P${i}`,
    name: `P${i}`,
    hand: h,
    peekedSlots: [] as number[],
    peekDone: true,
    seen: h.map((x) => x.id),
    connected: true,
    forfeited: false,
  }));
  return {
    seed: 't',
    shuffleCount: 0,
    round: 1,
    config: { wrongCameoPenalty: false },
    players,
    drawPile: [],
    discardPile: [c('5', 'H')],
    phase: 'PLAYING',
    turnIndex: 0,
    startingPlayerId: 'P0',
    turn: { playerId: 'P0', step: 'PICK', pendingPick: null, pendingPower: null },
    reaction: null,
    cameo: null,
    cameoUsed: false,
    pendingReveal: null,
    showdown: null,
    log: [],
    ...over,
  };
}

function asState(x: GameState | { error: string }): GameState {
  expect(isError(x)).toBe(false);
  return x as GameState;
}

// 1. Card values: 10=0, Joker=0.5, two Jokers=1.0
describe('1. card values', () => {
  it('10 is worth 0', () => {
    expect(cardValue(c('10'))).toBe(0);
  });
  it('a joker is worth 0.5', () => {
    expect(cardValue({ id: 'j', rank: 'JOKER', suit: 'NONE' })).toBe(0.5);
  });
  it('two jokers total 1.0', () => {
    expect(
      computeHandTotal([
        { id: 'j0', rank: 'JOKER', suit: 'NONE' },
        { id: 'j1', rank: 'JOKER', suit: 'NONE' },
      ]),
    ).toBe(1);
  });
  it('face cards and aces', () => {
    expect(cardValue(c('A'))).toBe(1);
    expect(cardValue(c('J'))).toBe(11);
    expect(cardValue(c('Q'))).toBe(12);
    expect(cardValue(c('K'))).toBe(13);
    expect(cardValue(c('7'))).toBe(7);
  });
});

// 2. Deck has exactly 54 cards (52 + 2 Jokers)
describe('2. deck composition', () => {
  it('has 54 cards with 2 jokers', () => {
    const deck = createDeck();
    expect(deck.length).toBe(54);
    expect(deck.filter((x) => x.rank === 'JOKER').length).toBe(2);
    expect(new Set(deck.map((x) => x.id)).size).toBe(54);
  });
  it('shuffle is deterministic per seed', () => {
    const a = createDeck('seed-1').map((x) => x.id);
    const b = createDeck('seed-1').map((x) => x.id);
    const d = createDeck('seed-2').map((x) => x.id);
    expect(a).toEqual(b);
    expect(a).not.toEqual(d);
  });
});

// 3. Match discard from draw: all rank + picked discarded; no refill
describe('3. match discard from draw', () => {
  it('discards all matching hand cards + picked; hand shrinks with no refill', () => {
    const pick = c('3', 'H');
    const st = mkState([[c('3', 'S'), c('7', 'D'), c('9', 'C')], [c('K')], [c('Q')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: pick, source: 'draw' }, pendingPower: null },
    });
    const s = asState(applyAction(st, { type: 'MATCH', playerId: 'P0', slots: [0] }));
    expect(s.players[0].hand.length).toBe(2);
    expect(s.players[0].hand.some((x) => x.rank === '3')).toBe(false);
    expect(s.discardPile.filter((x) => x.rank === '3').length).toBe(2);
  });
});

// 4. Match discard from face-up (Q5c): taken card included in discard
describe('4. match discard from face-up', () => {
  it('includes the taken card in the discard', () => {
    const pick = c('3', 'H');
    const st = mkState([[c('3', 'S'), c('8')], [c('K')], [c('Q')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: pick, source: 'discard' }, pendingPower: null },
    });
    const s = asState(applyAction(st, { type: 'MATCH', playerId: 'P0', slots: [0] }));
    expect(s.discardPile.some((x) => x.id === pick.id)).toBe(true);
    expect(s.discardPile.filter((x) => x.rank === '3').length).toBe(2);
    expect(s.players[0].hand.length).toBe(1);
  });
});

// 5. Misfire adds picked card; hand can exceed 5
describe('5. misfire', () => {
  it('keeps hand, adds picked card, hand can exceed 5', () => {
    const pick = c('3', 'H');
    const st = mkState(
      [[c('2'), c('4'), c('6'), c('8'), c('9')], [c('K')], [c('Q')]],
      { turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: pick, source: 'draw' }, pendingPower: null } },
    );
    const s = asState(applyAction(st, { type: 'MATCH', playerId: 'P0', slots: [0] }));
    expect(s.players[0].hand.length).toBe(6);
    expect(s.players[0].hand.some((x) => x.id === pick.id)).toBe(true);
    // No placement on misfire -> no reaction window.
    expect(s.reaction).toBeNull();
  });
});

// 6. J/Q/K power only on draw from Draw Pile
describe('6. power only on draw', () => {
  it('offers POWER when a face card is drawn', () => {
    const st = mkState([[c('2')], [c('K')], [c('Q')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: c('J', 'H'), source: 'draw' }, pendingPower: null },
    });
    expect(getLegalActions(st, 'P0')).toContain('POWER');
  });
  it('does not offer POWER when a face card is taken from discard', () => {
    const st = mkState([[c('2')], [c('K')], [c('Q')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: c('J', 'H'), source: 'discard' }, pendingPower: null },
    });
    expect(getLegalActions(st, 'P0')).not.toContain('POWER');
    expect(isError(applyAction(st, { type: 'POWER', playerId: 'P0' }))).toBe(true);
  });
});

// 7. Power requires discarding face card first; turn ends after power
describe('7. power flow', () => {
  it('places the face card, then resolves power and ends the turn', () => {
    const jack = c('J', 'H');
    const st = mkState([[c('2'), c('4')], [c('K')], [c('7')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: jack, source: 'draw' }, pendingPower: null },
    });
    const afterPower = asState(applyAction(st, { type: 'POWER', playerId: 'P0' }));
    expect(afterPower.discardPile[afterPower.discardPile.length - 1].id).toBe(jack.id);
    expect(afterPower.turn!.step).toBe('POWER_TARGET');
    const afterTarget = asState(applyAction(afterPower, { type: 'POWER_TARGET', playerId: 'P0', ownSlot: 0 }));
    // No replace/reject/match after power: player only has the end-of-turn Cameo option.
    expect(afterTarget.turn!.playerId).toBe('P0');
    expect(afterTarget.turn!.step).toBe('CAMEO_OPT');
    expect(getLegalActions(afterTarget, 'P0').sort()).toEqual(['CALL_CAMEO', 'END_TURN']);
    // Ending the turn advances to the next player.
    const next = asState(applyAction(afterTarget, { type: 'END_TURN', playerId: 'P0' }));
    expect(next.turn!.playerId).toBe('P1');
    expect(next.turn!.step).toBe('PICK');
  });

  it('K blind swap exchanges cards and clears knowledge', () => {
    const king = c('K', 'H');
    const st = mkState([[c('2', 'S')], [c('9', 'D')], [c('7')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: king, source: 'draw' }, pendingPower: null },
    });
    const afterPower = asState(applyAction(st, { type: 'POWER', playerId: 'P0' }));
    const afterSwap = asState(
      applyAction(afterPower, { type: 'POWER_TARGET', playerId: 'P0', ownSlot: 0, targetPlayerId: 'P1', targetSlot: 0 }),
    );
    expect(afterSwap.players[0].hand[0].rank).toBe('9');
    expect(afterSwap.players[1].hand[0].rank).toBe('2');
    // Neither player knows the swapped-in card.
    expect(afterSwap.players[0].seen).not.toContain(afterSwap.players[0].hand[0].id);
    expect(afterSwap.players[1].seen).not.toContain(afterSwap.players[1].hand[0].id);
  });
});

// 8. Normal path: J/Q/K replace/reject/match without power
describe('8. normal path for face cards', () => {
  it('rejects a drawn Q without triggering power', () => {
    const queen = c('Q', 'H');
    const st = mkState([[c('2'), c('4')], [c('K')], [c('7')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: queen, source: 'draw' }, pendingPower: null },
    });
    const s = asState(applyAction(st, { type: 'REJECT', playerId: 'P0' }));
    expect(s.discardPile[s.discardPile.length - 1].id).toBe(queen.id);
    expect(s.turn!.pendingPower).toBeNull();
    expect(s.turn!.step).toBe('CAMEO_OPT');
  });
});

// 9. Reaction: 5s window, one card, first-wins, active player excluded
describe('9. reaction window', () => {
  it('opens a 5s window, first valid reaction wins, active excluded', () => {
    const st = mkState([[c('2'), c('7', 'S')], [c('7', 'H')], [c('7', 'D')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: c('9'), source: 'draw' }, pendingPower: null },
    });
    // P0 replaces its 7 (slot 1) -> the 7 is placed face-up.
    const placed = asState(applyAction(st, { type: 'REPLACE', playerId: 'P0', slot: 1 }));
    expect(placed.reaction).not.toBeNull();
    expect(placed.reaction!.rank).toBe('7');
    expect(placed.reaction!.endsAt - placed.reaction!.startedAt).toBe(5000);
    expect(placed.reaction!.eligiblePlayerIds.sort()).toEqual(['P1', 'P2']);

    // Active player cannot react.
    expect(isError(applyAction(placed, { type: 'REACT', playerId: 'P0', slot: 1 }))).toBe(true);

    // P1 reacts first and wins.
    const r1 = asState(applyAction(placed, { type: 'REACT', playerId: 'P1', slot: 0 }));
    expect(r1.reaction!.reactedById).toBe('P1');
    expect(r1.players[1].hand.length).toBe(0);

    // P2 cannot react anymore; card stays in hand.
    expect(isError(applyAction(r1, { type: 'REACT', playerId: 'P2', slot: 0 }))).toBe(true);
  });
});

// 10. No reaction on taking from discard
describe('10. no reaction on take from discard', () => {
  it('taking a card from discard never opens a reaction window', () => {
    const st = mkState([[c('2')], [c('7', 'H')], [c('9')]], {
      discardPile: [c('7', 'S')],
      turn: { playerId: 'P0', step: 'PICK', pendingPick: null, pendingPower: null },
    });
    const s = asState(applyAction(st, { type: 'PICK', playerId: 'P0', source: 'discard' }));
    expect(s.reaction).toBeNull();
    expect(s.turn!.step).toBe('RESOLVE');
  });
});

// 11. Cameo only end of turn after action
describe('11. cameo timing', () => {
  it('cannot be called before completing the turn action', () => {
    const st = mkState([[c('2')], [c('K')], [c('Q')]], {
      turn: { playerId: 'P0', step: 'PICK', pendingPick: null, pendingPower: null },
    });
    expect(getLegalActions(st, 'P0')).not.toContain('CALL_CAMEO');
    expect(isError(applyAction(st, { type: 'CALL_CAMEO', playerId: 'P0' }))).toBe(true);
  });
  it('is available at the end-of-turn cameo option', () => {
    const st = mkState([[c('2')], [c('K')], [c('Q')]], {
      turn: { playerId: 'P0', step: 'CAMEO_OPT', pendingPick: null, pendingPower: null },
    });
    expect(getLegalActions(st, 'P0')).toContain('CALL_CAMEO');
  });
});

// 12. Cameo end: stops after player before caller
describe('12. cameo round end order', () => {
  it('continues until the player immediately before the caller (A,B,C,D)', () => {
    const st = mkState(
      [[c('K')], [c('Q')], [c('J')], [c('10')]],
      {
        turnIndex: 1,
        drawPile: [c('2'), c('3'), c('4')], // distinct ranks nobody holds -> no reactions
        turn: { playerId: 'P1', step: 'CAMEO_OPT', pendingPick: null, pendingPower: null },
      },
    );
    // B (P1) calls Cameo.
    let s = asState(applyAction(st, { type: 'CALL_CAMEO', playerId: 'P1' }));
    expect(s.cameo!.callerId).toBe('P1');
    expect(s.turn!.playerId).toBe('P2'); // C plays next

    const runTurn = (state: GameState, pid: string): GameState => {
      let r = asState(applyAction(state, { type: 'PICK', playerId: pid, source: 'draw' }));
      r = asState(applyAction(r, { type: 'REJECT', playerId: pid }));
      return asState(applyAction(r, { type: 'END_TURN', playerId: pid }));
    };

    s = runTurn(s, 'P2'); // C
    expect(s.phase).toBe('PLAYING');
    expect(s.turn!.playerId).toBe('P3'); // D
    s = runTurn(s, 'P3'); // D
    expect(s.turn!.playerId).toBe('P0'); // A
    s = runTurn(s, 'P0'); // A (player before caller B)
    // Now it would be B again -> showdown instead.
    expect(s.phase).toBe('SHOWDOWN');
  });
});

// 13. Only one Cameo per round
describe('13. one cameo per round', () => {
  it('locks further cameo calls after the first', () => {
    const st = mkState([[c('K')], [c('Q')], [c('J')]], {
      turn: { playerId: 'P0', step: 'CAMEO_OPT', pendingPick: null, pendingPower: null },
      drawPile: [c('2'), c('3')],
    });
    const s = asState(applyAction(st, { type: 'CALL_CAMEO', playerId: 'P0' }));
    expect(s.cameoUsed).toBe(true);
    expect(s.turn!.playerId).toBe('P1');
    expect(getLegalActions(s, 'P1')).not.toContain('CALL_CAMEO');
    // P1 finishes a turn and still cannot call cameo at CAMEO_OPT.
    let r = asState(applyAction(s, { type: 'PICK', playerId: 'P1', source: 'draw' }));
    r = asState(applyAction(r, { type: 'REJECT', playerId: 'P1' }));
    expect(getLegalActions(r, 'P1')).not.toContain('CALL_CAMEO');
    expect(isError(applyAction(r, { type: 'CALL_CAMEO', playerId: 'P1' }))).toBe(true);
  });
});

// 14. Auto-Cameo at 0 cards after turn resolves
describe('14. auto-cameo at 0 cards', () => {
  it('auto-calls cameo when the hand hits 0 after resolving', () => {
    const pick = c('3', 'H');
    const st = mkState([[c('3', 'S')], [c('K')], [c('Q')]], {
      turn: { playerId: 'P0', step: 'RESOLVE', pendingPick: { card: pick, source: 'draw' }, pendingPower: null },
      drawPile: [c('2')],
    });
    const s = asState(applyAction(st, { type: 'MATCH', playerId: 'P0', slots: [0] }));
    expect(s.players[0].hand.length).toBe(0);
    expect(s.cameoUsed).toBe(true);
    expect(s.cameo!.callerId).toBe('P0');
  });
});

// 15. Optional +5 penalty applied only when enabled and caller not lowest
describe('15. wrong-cameo penalty', () => {
  it('adds +5 only when enabled and the caller is not lowest', () => {
    const base = mkState([[c('2')], [c('5'), c('K')], [c('8')]], {
      cameo: { callerId: 'P1', callerName: 'P1' },
      cameoUsed: true,
      phase: 'SHOWDOWN',
    });
    const enabled = { ...base, config: { wrongCameoPenalty: true } };
    const r = computeShowdown(enabled);
    const p1 = r.players.find((p) => p.id === 'P1')!;
    expect(p1.penalty).toBe(5);
    expect(p1.finalTotal).toBe(23);
    expect(r.winnerIds).toEqual(['P0']);
  });
  it('does not apply the penalty when disabled', () => {
    const base = mkState([[c('2')], [c('5'), c('K')], [c('8')]], {
      cameo: { callerId: 'P1', callerName: 'P1' },
      config: { wrongCameoPenalty: false },
      phase: 'SHOWDOWN',
    });
    const r = computeShowdown(base);
    expect(r.players.find((p) => p.id === 'P1')!.penalty).toBe(0);
  });
  it('does not apply the penalty when the caller is (tied for) lowest', () => {
    const base = mkState([[c('2')], [c('2', 'H')], [c('8')]], {
      cameo: { callerId: 'P1', callerName: 'P1' },
      config: { wrongCameoPenalty: true },
      phase: 'SHOWDOWN',
    });
    const r = computeShowdown(base);
    expect(r.players.find((p) => p.id === 'P1')!.penalty).toBe(0);
  });
});

// 16. Shared win on tied lowest (including 0 vs 0)
describe('16. shared wins', () => {
  it('two players tied at 0 both win', () => {
    const base = mkState([[c('10')], [c('10', 'H')], [c('5')]], { phase: 'SHOWDOWN' });
    const r = computeShowdown(base);
    expect(r.winnerIds.sort()).toEqual(['P0', 'P1']);
  });
});

// 17. Card conservation = 54 always
describe('17. card conservation', () => {
  it('stays at 54 through a created game and a sequence of actions', () => {
    const game = createGame({
      players: [
        { id: 'A', name: 'A' },
        { id: 'B', name: 'B' },
        { id: 'C', name: 'C' },
      ],
      seed: 'conserve',
      wrongCameoPenalty: false,
      startingPlayerId: 'A',
    });
    expect(countAllCards(game)).toBe(54);

    let s = game;
    for (const pid of ['A', 'B', 'C']) {
      s = asState(applyAction(s, { type: 'PEEK', playerId: pid, slot: 0 }));
      s = asState(applyAction(s, { type: 'PEEK', playerId: pid, slot: 1 }));
      s = asState(applyAction(s, { type: 'PEEK_COMPLETE', playerId: pid }));
      expect(countAllCards(s)).toBe(54);
    }
    expect(s.phase).toBe('PLAYING');

    const active = s.turn!.playerId;
    s = asState(applyAction(s, { type: 'PICK', playerId: active, source: 'draw' }));
    expect(countAllCards(s)).toBe(54);
    s = asState(applyAction(s, { type: 'REPLACE', playerId: active, slot: 0 }));
    expect(countAllCards(s)).toBe(54);
  });
});

// Bonus: private hands never leak to other clients
describe('bonus: view redaction', () => {
  it('hides unpeeked own cards and all opponent card identities', () => {
    const game = createGame({
      players: [
        { id: 'A', name: 'A' },
        { id: 'B', name: 'B' },
        { id: 'C', name: 'C' },
      ],
      seed: 'redact',
      wrongCameoPenalty: false,
      startingPlayerId: 'A',
    });
    const s = asState(applyAction(game, { type: 'PEEK', playerId: 'A', slot: 0 }));
    const view = getPlayerView(s, 'A');
    // Own cards are never shown face-up in the hand (memory game); the peek is
    // delivered transiently via peek.revealed for a brief flash on the client.
    expect(view.you.hand.every((h) => !h.known)).toBe(true);
    expect(view.peek?.revealed.length).toBe(1);
    expect(view.peek?.revealed[0].slot).toBe(0);
    // Opponents expose only counts, never card identities.
    expect(view.opponents.every((o) => o.handCount === 5)).toBe(true);
    expect(JSON.stringify(view.opponents)).not.toContain('"rank"');
  });
});
