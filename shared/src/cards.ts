import type { Card, Rank, Suit } from './types';
import { rngFromSeed, shuffle } from './rng';

export const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: Rank[] = [
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
];

/** Value of a single card per the Cameo rules. */
export function cardValue(card: Card): number {
  switch (card.rank) {
    case 'JOKER':
      return 0.5;
    case 'A':
      return 1;
    case '10':
      return 0;
    case 'J':
      return 11;
    case 'Q':
      return 12;
    case 'K':
      return 13;
    default:
      return parseInt(card.rank, 10);
  }
}

export function computeHandTotal(cards: Card[]): number {
  // Round to avoid floating point drift from summing 0.5 joker values.
  const total = cards.reduce((sum, c) => sum + cardValue(c), 0);
  return Math.round(total * 2) / 2;
}

/** Ranks match by rank only (suit ignored); jokers only match jokers. */
export function ranksMatch(a: Rank, b: Rank): boolean {
  return a === b;
}

/** The unshuffled 54-card deck: 52 standard + 2 jokers. */
export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${rank}${suit}`, rank, suit });
    }
  }
  deck.push({ id: 'JOKER0', rank: 'JOKER', suit: 'NONE' });
  deck.push({ id: 'JOKER1', rank: 'JOKER', suit: 'NONE' });
  return deck;
}

/** Create a deck, optionally shuffled deterministically from `seed`. */
export function createDeck(seed?: string): Card[] {
  const deck = buildDeck();
  if (!seed) return deck;
  return shuffle(deck, rngFromSeed(seed));
}
