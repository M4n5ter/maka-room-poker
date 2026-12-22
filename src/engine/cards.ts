export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;
export const SUITS = ['c', 'd', 'h', 's'] as const;

export type RankChar = (typeof RANKS)[number];
export type SuitChar = (typeof SUITS)[number];
export type CardCode = `${RankChar}${SuitChar}`;

export const FULL_DECK_SIZE = 52;

const RANK_INDEX_MAP: Record<string, number> = Object.fromEntries(
  RANKS.map((r, i) => [r, i]),
);
const SUIT_INDEX_MAP: Record<string, number> = Object.fromEntries(
  SUITS.map((s, i) => [s, i]),
);

export function cardToIndex(card: string): number {
  if (card.length !== 2) {
    throw new Error(`Invalid card code: ${card}`);
  }
  const r = RANK_INDEX_MAP[card[0]];
  const s = SUIT_INDEX_MAP[card[1]];
  if (r === undefined || s === undefined) {
    throw new Error(`Invalid card code: ${card}`);
  }
  return r * 4 + s;
}

export function indexToCard(index: number): CardCode {
  if (!Number.isInteger(index) || index < 0 || index >= FULL_DECK_SIZE) {
    throw new Error(`Invalid card index: ${index}`);
  }
  const r = RANKS[(index / 4) | 0];
  const s = SUITS[index % 4];
  return `${r}${s}` as CardCode;
}

export function cardRankValue(cardIndex: number): number {
  return ((cardIndex / 4) | 0) + 2;
}

export function cardSuitIndex(cardIndex: number): number {
  return cardIndex % 4;
}

export function rankValueToName(rankValue: number, plural = false): string {
  const names: Record<number, [string, string]> = {
    14: ['Ace', 'Aces'],
    13: ['King', 'Kings'],
    12: ['Queen', 'Queens'],
    11: ['Jack', 'Jacks'],
    10: ['Ten', 'Tens'],
    9: ['Nine', 'Nines'],
    8: ['Eight', 'Eights'],
    7: ['Seven', 'Sevens'],
    6: ['Six', 'Sixes'],
    5: ['Five', 'Fives'],
    4: ['Four', 'Fours'],
    3: ['Three', 'Threes'],
    2: ['Two', 'Twos'],
  };
  const pair = names[rankValue];
  if (!pair) return String(rankValue);
  return plural ? pair[1] : pair[0];
}

export type RngFn = () => number;

// Deterministic SplitMix32 PRNG used only when an explicit numeric seed is configured (e.g. tests).
export function createSeededRng(seed: number): RngFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    z = (z ^ (z >>> 16)) >>> 0;
    return z / 0x100000000;
  };
}

function cryptoRandomFloat(): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }
  return Math.random();
}

export function createShuffledDeck(rng?: RngFn): CardCode[] {
  const deck = new Array<CardCode>(FULL_DECK_SIZE);
  for (let i = 0; i < FULL_DECK_SIZE; i++) {
    deck[i] = indexToCard(i);
  }
  const nextFloat = rng ?? cryptoRandomFloat;
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}
