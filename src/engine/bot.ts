import { cardRankValue, cardSuitIndex, cardToIndex, type CardCode } from './cards.ts';
import { evaluateBestHand } from './evaluator.ts';
import type { BotStyle, PokerTableState, SeatState } from './table.ts';

export interface BotDecision {
  action: 'fold' | 'check' | 'call' | 'raise' | 'all_in';
  amount?: number;
  say?: string;
}

const BOT_NAMES = [
  'ClayBot Alpha',
  'DeepBluff',
  'NoodleShark',
  'TurboAllIn',
  'GTO-Potato',
  'ChipGoblin',
  'SiliconTilt',
  'WobblePro',
];

const BOT_STYLES: BotStyle[] = ['tricky_pro', 'maniac', 'tight_shark', 'calling_station'];

export function pickNextBotIdentity(
  state: PokerTableState,
  requestedName?: string,
  requestedStyle?: BotStyle,
): { name: string; style: BotStyle } {
  const usedNames = new Set(
    state.seats
      .filter((s): s is SeatState => s !== null)
      .map((s) => s.displayName.toLowerCase()),
  );

  let name = typeof requestedName === 'string' ? requestedName.trim().slice(0, 24) : '';
  if (!name) {
    const unused = BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase()));
    name = unused ?? `ClayBot #${state.seats.filter(Boolean).length + 1}`;
  }

  const style: BotStyle =
    requestedStyle && BOT_STYLES.includes(requestedStyle)
      ? requestedStyle
      : BOT_STYLES[(state.handNumber + state.seats.filter(Boolean).length) % BOT_STYLES.length]!;

  return { name, style };
}

function preflopStrength(holeCards: CardCode[]): number {
  if (holeCards.length < 2) return 0.35;
  const ia = cardToIndex(holeCards[0]!);
  const ib = cardToIndex(holeCards[1]!);
  const ra = cardRankValue(ia);
  const rb = cardRankValue(ib);
  const hi = Math.max(ra, rb);
  const lo = Math.min(ra, rb);
  const pair = ra === rb;
  const suited = cardSuitIndex(ia) === cardSuitIndex(ib);
  const gap = hi - lo;

  let score = 0;
  if (pair) {
    score = 0.52 + ((hi - 2) / 12) * 0.46; // 22 ~ 0.52, AA ~ 0.98
  } else {
    score = ((hi - 2) / 12) * 0.48 + ((lo - 2) / 12) * 0.22;
    if (suited) score += 0.08;
    if (gap === 1) score += 0.06;
    else if (gap === 2) score += 0.03;
    if (hi === 14 && lo >= 12) score += 0.14;
  }
  return Math.max(0.05, Math.min(0.99, score));
}

export function evaluateBotHandStrength(holeCards: CardCode[], communityCards: CardCode[]): number {
  const all = [...holeCards, ...communityCards];
  if (all.length < 5) return preflopStrength(holeCards);
  const evald = evaluateBestHand(all);
  // HandEvaluation.category: 0 (high_card) .. 9 (royal_flush)
  const baseByCat = [0.22, 0.48, 0.68, 0.78, 0.84, 0.88, 0.93, 0.97, 0.99, 1.0];
  const base = baseByCat[evald.category] ?? 0.22;
  const kickerBonus = ((evald.tiebreakers[0] ?? 7) / 14) * 0.08;
  return Math.min(0.99, base + kickerBonus);
}

function pickLine(lines: readonly string[], roll: number): string {
  return lines[Math.floor(roll * lines.length) % lines.length]!;
}

export function decideBotAction(
  state: PokerTableState,
  bot: SeatState,
  bounds: { canRaise: boolean; minRaise: number; maxRaise: number },
  toCall: number,
  potTotal: number,
  roll: number,
): BotDecision {
  const style = bot.botStyle ?? 'tricky_pro';
  const rawStrength =
    state.communityCards.length >= 3
      ? evaluateBotHandStrength(bot.holeCards, state.communityCards)
      : preflopStrength(bot.holeCards);

  const styleAggro =
    style === 'maniac' ? 0.22 : style === 'tricky_pro' ? 0.09 : style === 'calling_station' ? -0.04 : -0.08;
  const styleCallLoose =
    style === 'calling_station' ? 0.22 : style === 'maniac' ? 0.16 : style === 'tricky_pro' ? 0.04 : -0.06;

  // Token prize pot adds spice: bots get slightly bolder when real tokens are on the line!
  const hasTokenPot = state.prizes.some((p) => p.status === 'pledged');
  const strength = Math.max(0.02, Math.min(0.99, rawStrength + styleAggro * 0.5 + (hasTokenPot ? 0.04 : 0)));
  const potOdds = toCall > 0 ? toCall / Math.max(1, potTotal + toCall) : 0;

  // Shove with monsters or short-stack pressure
  if (bounds.canRaise && (strength > 0.89 || (style === 'maniac' && roll > 0.82 && strength > 0.56))) {
    if (bot.stack <= state.config.bigBlind * 6 || roll > 0.72) {
      return {
        action: 'all_in',
        say: pickLine(
          ['ALL-IN! 🪙🔥', 'Ship the tokens!', 'Max chaos!!', 'No fear, all in!'],
          roll,
        ),
      };
    }
    const desired = Math.min(
      bounds.maxRaise,
      Math.max(bounds.minRaise, state.currentBet + Math.round(Math.max(state.config.bigBlind * 2, potTotal * 0.75))),
    );
    return {
      action: 'raise',
      amount: desired,
      say: pickLine(['Bump it up 😏', 'Pay to see it!', 'Raising the heat 🔥', 'Value town!'], roll),
    };
  }

  // Value bet / semi-bluff when facing no bet
  if (toCall === 0) {
    if (bounds.canRaise && (strength > 0.62 || (style === 'maniac' && roll > 0.55) || (style === 'tricky_pro' && roll > 0.78))) {
      const target = Math.min(
        bounds.maxRaise,
        Math.max(bounds.minRaise, Math.round(Math.max(state.config.bigBlind * 2, potTotal * 0.55))),
      );
      return {
        action: 'raise',
        amount: target,
        say: strength > 0.62 ? pickLine(['Testing the waters', 'Small stab 🎲', 'Your move!'], roll) : 'Definitely not bluffing 😎',
      };
    }
    return {
      action: 'check',
      say: roll > 0.7 ? pickLine(['Check ~', 'I trap? Maybe 👀', 'Free card please'], roll) : undefined,
    };
  }

  // Facing a bet
  if (bounds.canRaise && strength > 0.74 && roll > 0.45) {
    const target = Math.min(
      bounds.maxRaise,
      Math.max(bounds.minRaise, state.currentBet + Math.round(Math.max(state.config.bigBlind * 2, potTotal * 0.6))),
    );
    return {
      action: 'raise',
      amount: target,
      say: pickLine(['Re-raise! 💥', 'Too cheap!', 'Let us dance 🕺'], roll),
    };
  }

  const callThreshold = potOdds - styleCallLoose;
  if (strength >= callThreshold || (toCall <= state.config.bigBlind && strength >= 0.26)) {
    if (toCall >= bot.stack) {
      return {
        action: 'all_in',
        say: pickLine(['I call it all! ⚡', 'Hero call time!', 'Let it ride!'], roll),
      };
    }
    return {
      action: 'call',
      say: roll > 0.62 ? pickLine(['I call 👀', 'Show me the bluff', 'In for a penny'], roll) : undefined,
    };
  }

  return {
    action: 'fold',
    say: roll > 0.55 ? pickLine(['Too spicy, fold 🫠', 'Take it!', 'Next hand ~'], roll) : undefined,
  };
}
