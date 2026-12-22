import { cardRankValue, cardSuitIndex, cardToIndex, indexToCard, rankValueToName } from './cards.ts';

export const HAND_CATEGORIES = [
  'high_card',
  'one_pair',
  'two_pair',
  'three_of_a_kind',
  'straight',
  'flush',
  'full_house',
  'four_of_a_kind',
  'straight_flush',
  'royal_flush',
] as const;

export type HandCategoryName = (typeof HAND_CATEGORIES)[number];

export interface HandEvaluation {
  category: number;
  categoryName: HandCategoryName;
  label: string;
  score: number;
  bestFive: string[];
  tiebreakers: number[];
}

const BASE = 15;
const P4 = BASE * BASE * BASE * BASE;
const P3 = BASE * BASE * BASE;
const P2 = BASE * BASE;
const P1 = BASE;
const P5 = P4 * BASE;

function encodeScore(category: number, tb: number[]): number {
  return (
    category * P5 +
    (tb[0] ?? 0) * P4 +
    (tb[1] ?? 0) * P3 +
    (tb[2] ?? 0) * P2 +
    (tb[3] ?? 0) * P1 +
    (tb[4] ?? 0)
  );
}

interface RawFiveResult {
  category: number;
  score: number;
  tiebreakers: number[];
  orderedIndices: number[];
}

function evaluateFiveIndices(c0: number, c1: number, c2: number, c3: number, c4: number): RawFiveResult {
  const cards = [c0, c1, c2, c3, c4];
  // Sort cards descending by rank value (14..2), then suit for determinism.
  cards.sort((a, b) => {
    const diff = cardRankValue(b) - cardRankValue(a);
    return diff !== 0 ? diff : b - a;
  });

  const r0 = cardRankValue(cards[0]);
  const r1 = cardRankValue(cards[1]);
  const r2 = cardRankValue(cards[2]);
  const r3 = cardRankValue(cards[3]);
  const r4 = cardRankValue(cards[4]);

  const s0 = cardSuitIndex(cards[0]);
  const isFlush =
    s0 === cardSuitIndex(cards[1]) &&
    s0 === cardSuitIndex(cards[2]) &&
    s0 === cardSuitIndex(cards[3]) &&
    s0 === cardSuitIndex(cards[4]);

  const allDistinct = r0 !== r1 && r1 !== r2 && r2 !== r3 && r3 !== r4;
  let straightHigh = 0;
  let isWheel = false;
  if (allDistinct) {
    if (r0 - r4 === 4) {
      straightHigh = r0;
    } else if (r0 === 14 && r1 === 5 && r2 === 4 && r3 === 3 && r4 === 2) {
      // A-2-3-4-5 wheel straight has high card 5, not Ace.
      straightHigh = 5;
      isWheel = true;
    }
  }

  if (isFlush && straightHigh > 0) {
    const ordered = isWheel ? [cards[1], cards[2], cards[3], cards[4], cards[0]] : cards;
    const category = straightHigh === 14 ? 9 : 8;
    const tb = [straightHigh, 0, 0, 0, 0];
    return { category, score: encodeScore(category, tb), tiebreakers: [straightHigh], orderedIndices: ordered };
  }

  // Group counts by rank; since cards are already rank-sorted descending, group extraction is O(5).
  const ranks = [r0, r1, r2, r3, r4];
  const groups: Array<{ rank: number; count: number; items: number[] }> = [];
  for (let i = 0; i < 5; i++) {
    const rv = ranks[i];
    const last = groups[groups.length - 1];
    if (last && last.rank === rv) {
      last.count++;
      last.items.push(cards[i]);
    } else {
      groups.push({ rank: rv, count: 1, items: [cards[i]] });
    }
  }

  // Sort groups by count descending, then rank descending.
  groups.sort((a, b) => (b.count !== a.count ? b.count - a.count : b.rank - a.rank));
  const orderedIndices: number[] = [];
  for (const g of groups) {
    for (const idx of g.items) orderedIndices.push(idx);
  }

  const g0 = groups[0];
  const g1 = groups[1];

  if (g0.count === 4) {
    const tb = [g0.rank, g1.rank];
    return { category: 7, score: encodeScore(7, tb), tiebreakers: tb, orderedIndices };
  }

  if (g0.count === 3 && g1.count === 2) {
    const tb = [g0.rank, g1.rank];
    return { category: 6, score: encodeScore(6, tb), tiebreakers: tb, orderedIndices };
  }

  if (isFlush) {
    const tb = [r0, r1, r2, r3, r4];
    return { category: 5, score: encodeScore(5, tb), tiebreakers: tb, orderedIndices: cards };
  }

  if (straightHigh > 0) {
    const ordered = isWheel ? [cards[1], cards[2], cards[3], cards[4], cards[0]] : cards;
    const tb = [straightHigh];
    return { category: 4, score: encodeScore(4, tb), tiebreakers: tb, orderedIndices: ordered };
  }

  if (g0.count === 3) {
    const tb = [g0.rank, groups[1].rank, groups[2].rank];
    return { category: 3, score: encodeScore(3, tb), tiebreakers: tb, orderedIndices };
  }

  if (g0.count === 2 && g1.count === 2) {
    const tb = [g0.rank, g1.rank, groups[2].rank];
    return { category: 2, score: encodeScore(2, tb), tiebreakers: tb, orderedIndices };
  }

  if (g0.count === 2) {
    const tb = [g0.rank, groups[1].rank, groups[2].rank, groups[3].rank];
    return { category: 1, score: encodeScore(1, tb), tiebreakers: tb, orderedIndices };
  }

  const tb = [r0, r1, r2, r3, r4];
  return { category: 0, score: encodeScore(0, tb), tiebreakers: tb, orderedIndices: cards };
}

function buildHandLabel(category: number, tb: number[]): string {
  switch (category) {
    case 9:
      return 'Royal Flush';
    case 8:
      return `Straight Flush, ${rankValueToName(tb[0])} High`;
    case 7:
      return `Four of a Kind, ${rankValueToName(tb[0], true)}`;
    case 6:
      return `Full House, ${rankValueToName(tb[0], true)} full of ${rankValueToName(tb[1], true)}`;
    case 5:
      return `Flush, ${rankValueToName(tb[0])} High`;
    case 4:
      return `Straight, ${rankValueToName(tb[0])} High`;
    case 3:
      return `Three of a Kind, ${rankValueToName(tb[0], true)}`;
    case 2:
      return `Two Pair, ${rankValueToName(tb[0], true)} and ${rankValueToName(tb[1], true)}`;
    case 1:
      return `Pair of ${rankValueToName(tb[0], true)}`;
    default:
      return `High Card, ${rankValueToName(tb[0])}`;
  }
}

export function evaluateBestHand(cards: readonly string[]): HandEvaluation {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`Expected 5 to 7 cards, received ${cards.length}`);
  }
  const indices = cards.map(cardToIndex);
  const seen = new Set<number>(indices);
  if (seen.size !== indices.length) {
    throw new Error(`Duplicate cards in hand: ${cards.join(', ')}`);
  }

  let best: RawFiveResult | null = null;
  const n = indices.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const res = evaluateFiveIndices(indices[a], indices[b], indices[c], indices[d], indices[e]);
            if (!best || res.score > best.score) {
              best = res;
            }
          }
        }
      }
    }
  }

  const winner = best!;
  return {
    category: winner.category,
    categoryName: HAND_CATEGORIES[winner.category],
    label: buildHandLabel(winner.category, winner.tiebreakers),
    score: winner.score,
    bestFive: winner.orderedIndices.map(indexToCard),
    tiebreakers: winner.tiebreakers,
  };
}

export function compareHands(a: HandEvaluation, b: HandEvaluation): number {
  return a.score - b.score;
}
