export interface PotContribution {
  seatIdx: number;
  contributed: number;
  folded: boolean;
}

export interface SidePot {
  amount: number;
  eligibleSeats: number[];
}

export interface PotBuildResult {
  pots: SidePot[];
  uncalledReturns: Array<{ seatIdx: number; amount: number }>;
}

export interface PotPayoutEntry {
  potIndex: number;
  amount: number;
  winners: Array<{ seatIdx: number; share: number }>;
}

export interface PotSettlementResult {
  payouts: PotPayoutEntry[];
  uncalledReturns: Array<{ seatIdx: number; amount: number }>;
  wonBySeat: Record<number, number>;
  totalsBySeat: Record<number, number>;
}

export function buildSidePots(players: readonly PotContribution[]): PotBuildResult {
  const active = players
    .filter((p) => p.contributed > 0)
    .map((p) => ({ seatIdx: p.seatIdx, contributed: p.contributed, folded: p.folded }));
  if (active.length === 0) {
    return { pots: [], uncalledReturns: [] };
  }

  const uncalledReturns: Array<{ seatIdx: number; amount: number }> = [];

  // Strip strictly uncalled excess above the highest contribution of any other player (live or folded)
  // so dead money from a folded intermediate bettor never traps uncalled chips inside a side pot.
  let maxContrib = 0;
  for (const p of active) {
    if (p.contributed > maxContrib) maxContrib = p.contributed;
  }
  const topPlayers = active.filter((p) => p.contributed === maxContrib);
  if (topPlayers.length === 1 && !topPlayers[0].folded) {
    const soleTop = topPlayers[0];
    let secondMax = 0;
    for (const p of active) {
      if (p.seatIdx !== soleTop.seatIdx && p.contributed > secondMax) {
        secondMax = p.contributed;
      }
    }
    const excess = soleTop.contributed - secondMax;
    if (excess > 0) {
      uncalledReturns.push({ seatIdx: soleTop.seatIdx, amount: excess });
      soleTop.contributed = secondMax;
    }
  }

  const effective = active.filter((p) => p.contributed > 0);
  if (effective.length === 0) {
    return { pots: [], uncalledReturns };
  }

  const levels = Array.from(
    new Set(effective.filter((p) => !p.folded).map((p) => p.contributed)),
  ).sort((a, b) => a - b);

  if (levels.length === 0) {
    const allLevels = Array.from(new Set(effective.map((p) => p.contributed))).sort((a, b) => a - b);
    const total = effective.reduce((sum, p) => sum + p.contributed, 0);
    return {
      pots: [
        {
          amount: total,
          eligibleSeats: effective
            .filter((p) => p.contributed === allLevels[allLevels.length - 1])
            .map((p) => p.seatIdx),
        },
      ],
      uncalledReturns,
    };
  }

  const pots: SidePot[] = [];
  let prev = 0;

  for (const level of levels) {
    const eligible = effective
      .filter((p) => !p.folded && p.contributed >= level)
      .map((p) => p.seatIdx)
      .sort((a, b) => a - b);

    let layerSum = 0;
    for (const p of effective) {
      if (p.contributed > prev) {
        layerSum += Math.min(p.contributed, level) - prev;
      }
    }

    if (layerSum > 0) {
      const last = pots[pots.length - 1];
      if (
        last &&
        last.eligibleSeats.length === eligible.length &&
        last.eligibleSeats.every((s, idx) => s === eligible[idx])
      ) {
        last.amount += layerSum;
      } else {
        pots.push({ amount: layerSum, eligibleSeats: eligible });
      }
    }
    prev = level;
  }

  let deadExcess = 0;
  for (const p of effective) {
    if (p.folded && p.contributed > prev) {
      deadExcess += p.contributed - prev;
    }
  }
  if (deadExcess > 0 && pots.length > 0) {
    pots[pots.length - 1].amount += deadExcess;
  }

  return { pots, uncalledReturns };
}

// Odd chips go clockwise starting immediately left of the dealer button.
function oddChipOrder(seats: readonly number[], dealerSeatIdx: number, maxSeats: number): number[] {
  return [...seats].sort((a, b) => {
    const da = (a - dealerSeatIdx - 1 + maxSeats * 2) % maxSeats;
    const db = (b - dealerSeatIdx - 1 + maxSeats * 2) % maxSeats;
    return da - db;
  });
}

export function settlePots(
  players: readonly PotContribution[],
  scoresBySeat: Readonly<Record<number, number>>,
  dealerSeatIdx: number,
  maxSeats = 8,
): PotSettlementResult {
  const { pots, uncalledReturns } = buildSidePots(players);
  const wonBySeat: Record<number, number> = {};
  const totalsBySeat: Record<number, number> = {};
  const payouts: PotPayoutEntry[] = [];

  for (const ret of uncalledReturns) {
    totalsBySeat[ret.seatIdx] = (totalsBySeat[ret.seatIdx] ?? 0) + ret.amount;
  }

  for (let i = 0; i < pots.length; i++) {
    const pot = pots[i];
    if (pot.amount <= 0 || pot.eligibleSeats.length === 0) continue;

    let bestScore = -Infinity;
    for (const s of pot.eligibleSeats) {
      const sc = scoresBySeat[s] ?? -Infinity;
      if (sc > bestScore) bestScore = sc;
    }

    const tiedWinners = pot.eligibleSeats.filter((s) => (scoresBySeat[s] ?? -Infinity) === bestScore);
    const orderedWinners = oddChipOrder(tiedWinners, dealerSeatIdx, maxSeats);
    const baseShare = Math.floor(pot.amount / orderedWinners.length);
    let remainder = pot.amount % orderedWinners.length;

    const winnerShares: Array<{ seatIdx: number; share: number }> = [];
    for (const seatIdx of orderedWinners) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder--;
      const share = baseShare + extra;
      wonBySeat[seatIdx] = (wonBySeat[seatIdx] ?? 0) + share;
      totalsBySeat[seatIdx] = (totalsBySeat[seatIdx] ?? 0) + share;
      winnerShares.push({ seatIdx, share });
    }

    payouts.push({
      potIndex: i,
      amount: pot.amount,
      winners: winnerShares,
    });
  }

  return { payouts, uncalledReturns, wonBySeat, totalsBySeat };
}
