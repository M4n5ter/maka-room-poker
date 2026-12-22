import { createSeededRng, createShuffledDeck, type CardCode, type RngFn } from './cards.ts';
import { evaluateBestHand, type HandEvaluation } from './evaluator.ts';
import { buildSidePots, settlePots, type PotContribution, type PotPayoutEntry, type SidePot } from './pots.ts';

export type SeatKind = 'human' | 'agent';

export interface RoomSeatRef {
  seatId: string;
  actorId: string;
  memberId: string;
  displayName: string;
  kind: SeatKind;
  isSelf?: boolean;
}

export type PokerPhase = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export interface TableConfig {
  maxSeats?: number;
  startingStack?: number;
  smallBlind?: number;
  bigBlind?: number;
  seed?: number;
}

export interface SeatState {
  seatIdx: number;
  seatId: string;
  actorId: string;
  memberId: string;
  displayName: string;
  kind: SeatKind;
  stack: number;
  holeCards: CardCode[];
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  connected: boolean;
  streetBet: number;
  totalContributed: number;
  hasActedThisStreet: boolean;
  actedSinceFullRaise: boolean;
  lastAction: string | null;
}

export interface ShowdownSeatSummary {
  seatIdx: number;
  displayName: string;
  holeCards: string[] | null;
  hand: HandEvaluation | null;
  wonAmount: number;
}

export interface HandResultSummary {
  handNumber: number;
  endedByFold: boolean;
  payouts: PotPayoutEntry[];
  uncalledReturns: Array<{ seatIdx: number; amount: number }>;
  winners: ShowdownSeatSummary[];
  revealedSeats: number[];
}

export interface ActionLogEntry {
  seq: number;
  handNumber: number;
  phase: PokerPhase;
  seatIdx: number | null;
  actorName: string;
  action: string;
  amount?: number;
  note?: string;
}

export interface PokerTableState {
  config: {
    maxSeats: number;
    startingStack: number;
    smallBlind: number;
    bigBlind: number;
    seed: number | null;
  };
  handNumber: number;
  actionSeq: number;
  phase: PokerPhase;
  dealerSeatIdx: number;
  smallBlindSeatIdx: number | null;
  bigBlindSeatIdx: number | null;
  actingSeatIdx: number | null;
  communityCards: CardCode[];
  deck: CardCode[];
  seats: Array<SeatState | null>;
  // Contributions from seats that stood up mid-hand stay in the pot so chips remain conserved.
  deadContributions: PotContribution[];
  // Active room member seatIds (both seated players and spectators) for datagram fan-out.
  roomSeatIds: string[];
  // Remembers each departed actor's stack on stand_up to prevent rat-holing / bypassing rebuy.
  departedStacks: Record<string, number>;
  currentBet: number;
  lastFullBetLevel: number;
  lastFullRaiseSize: number;
  lastResult: HandResultSummary | null;
  actionLog: ActionLogEntry[];
  rngCounter: number;
}

export interface LegalActionDescriptor {
  action: string;
  description: string;
  schema?: Record<string, unknown>;
  constraints?: Record<string, unknown>;
}

export interface PublicSeatView {
  seatIdx: number;
  seatId: string;
  actorId: string;
  memberId: string;
  displayName: string;
  kind: SeatKind;
  isSelf: boolean;
  stack: number;
  holeCards: string[] | null;
  cardCount: number;
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  connected: boolean;
  streetBet: number;
  totalContributed: number;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  isActing: boolean;
  lastAction: string | null;
  showdownHand: HandEvaluation | null;
}

export interface PokerSeatView {
  handNumber: number;
  phase: PokerPhase;
  turn: string;
  blinds: { smallBlind: number; bigBlind: number };
  startingStack: number;
  maxSeats: number;
  dealerSeatIdx: number;
  actingSeatIdx: number | null;
  mySeatIdx: number | null;
  myHoleCards: string[] | null;
  myBestHand: HandEvaluation | null;
  communityCards: string[];
  potTotal: number;
  pots: SidePot[];
  currentBet: number;
  toCall: number;
  minRaise: number | null;
  maxRaise: number | null;
  seats: Array<PublicSeatView | null>;
  lastResult: HandResultSummary | null;
  recentLog: ActionLogEntry[];
}

export interface SeatProjection {
  view: PokerSeatView;
  legalActions: LegalActionDescriptor[];
  turn: string;
}

export interface EngineMutationOutcome {
  ok: boolean;
  error?: string;
  events: Array<{ kind: string; payload: Record<string, unknown> }>;
}

const MAX_LOG_ENTRIES = 32;

export function getTurnToken(state: PokerTableState): string {
  return `h${state.handNumber}-s${state.actionSeq}`;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.max(min, Math.min(max, n));
}

export function createInitialTableState(config: TableConfig = {}): PokerTableState {
  const maxSeats = clampInt(config.maxSeats, 8, 2, 8);
  const smallBlind = clampInt(config.smallBlind, 10, 1, 100_000);
  const bigBlind = clampInt(config.bigBlind, smallBlind * 2, smallBlind, 200_000);
  const startingStack = clampInt(config.startingStack, bigBlind * 50, bigBlind * 2, 100_000_000);
  const seed = typeof config.seed === 'number' && Number.isFinite(config.seed) ? (config.seed >>> 0) : null;

  return {
    config: { maxSeats, startingStack, smallBlind, bigBlind, seed },
    handNumber: 0,
    actionSeq: 0,
    phase: 'waiting',
    dealerSeatIdx: -1,
    smallBlindSeatIdx: null,
    bigBlindSeatIdx: null,
    actingSeatIdx: null,
    communityCards: [],
    deck: [],
    seats: Array.from({ length: maxSeats }, () => null),
    deadContributions: [],
    roomSeatIds: [],
    departedStacks: {},
    currentBet: 0,
    lastFullBetLevel: 0,
    lastFullRaiseSize: bigBlind,
    lastResult: null,
    actionLog: [],
    rngCounter: 0,
  };
}

function pushLog(
  state: PokerTableState,
  seatIdx: number | null,
  actorName: string,
  action: string,
  amount?: number,
  note?: string,
): void {
  state.actionLog.push({
    seq: state.actionSeq,
    handNumber: state.handNumber,
    phase: state.phase,
    seatIdx,
    actorName,
    action,
    ...(amount !== undefined ? { amount } : {}),
    ...(note !== undefined ? { note } : {}),
  });
  if (state.actionLog.length > MAX_LOG_ENTRIES) {
    state.actionLog.splice(0, state.actionLog.length - MAX_LOG_ENTRIES);
  }
}

export function findSeatIndex(state: PokerTableState, seat: Pick<RoomSeatRef, 'seatId' | 'actorId'>): number {
  for (let i = 0; i < state.seats.length; i++) {
    const s = state.seats[i];
    if (!s) continue;
    if (seat.actorId && s.actorId === seat.actorId) return i;
    if (seat.seatId && s.seatId === seat.seatId) return i;
  }
  return -1;
}

function allPotContributions(state: PokerTableState): PotContribution[] {
  const list: PotContribution[] = [...state.deadContributions];
  for (const s of state.seats) {
    if (s && s.totalContributed > 0) {
      list.push({ seatIdx: s.seatIdx, contributed: s.totalContributed, folded: s.folded });
    }
  }
  return list;
}

export function getPotTotal(state: PokerTableState): number {
  let total = 0;
  for (const d of state.deadContributions) total += d.contributed;
  for (const s of state.seats) {
    if (s) total += s.totalContributed;
  }
  return total;
}

function nextSeatClockwise(
  state: PokerTableState,
  fromIdx: number,
  predicate: (seat: SeatState) => boolean,
): number | null {
  const n = state.seats.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIdx + step + n) % n;
    const seat = state.seats[idx];
    if (seat && predicate(seat)) return idx;
  }
  return null;
}

function livePlayers(state: PokerTableState): SeatState[] {
  return state.seats.filter((s): s is SeatState => Boolean(s && s.inHand && !s.folded));
}

function actionablePlayers(state: PokerTableState): SeatState[] {
  return state.seats.filter((s): s is SeatState => Boolean(s && s.inHand && !s.folded && !s.allIn));
}

function createDeckForHand(state: PokerTableState): CardCode[] {
  let rng: RngFn | undefined;
  if (state.config.seed !== null) {
    state.rngCounter++;
    rng = createSeededRng((state.config.seed ^ Math.imul(state.rngCounter, 0x9e3779b1)) >>> 0);
  }
  return createShuffledDeck(rng);
}

function commitChips(seat: SeatState, amount: number): number {
  const actual = Math.max(0, Math.min(seat.stack, Math.floor(amount)));
  seat.stack -= actual;
  seat.streetBet += actual;
  seat.totalContributed += actual;
  if (seat.stack === 0) {
    seat.allIn = true;
  }
  return actual;
}

function isHandActive(phase: PokerPhase): boolean {
  return phase === 'preflop' || phase === 'flop' || phase === 'turn' || phase === 'river';
}

function recordRoomSeat(state: PokerTableState, seatId: string): void {
  if (seatId && !state.roomSeatIds.includes(seatId)) {
    state.roomSeatIds.push(seatId);
  }
}

function removeRoomSeat(state: PokerTableState, seatId: string): void {
  const i = state.roomSeatIds.indexOf(seatId);
  if (i >= 0) state.roomSeatIds.splice(i, 1);
}

export function handleJoin(state: PokerTableState, seat: RoomSeatRef): EngineMutationOutcome {
  recordRoomSeat(state, seat.seatId);
  const idx = findSeatIndex(state, seat);
  if (idx >= 0) {
    const existing = state.seats[idx]!;
    existing.connected = true;
    existing.seatId = seat.seatId;
    existing.memberId = seat.memberId;
    existing.displayName = seat.displayName || existing.displayName;
    existing.kind = seat.kind;
    state.actionSeq++;
    return {
      ok: true,
      events: [{ kind: 'seat_reconnected', payload: { seatIdx: idx, displayName: existing.displayName } }],
    };
  }
  return { ok: true, events: [] };
}

export function handleLeave(state: PokerTableState, seat: RoomSeatRef): EngineMutationOutcome {
  removeRoomSeat(state, seat.seatId);
  const idx = findSeatIndex(state, seat);
  if (idx < 0) {
    return { ok: true, events: [] };
  }
  const existing = state.seats[idx]!;
  existing.connected = false;
  state.actionSeq++;
  return {
    ok: true,
    events: [{ kind: 'seat_disconnected', payload: { seatIdx: idx, displayName: existing.displayName } }],
  };
}

export function sitDown(
  state: PokerTableState,
  seat: RoomSeatRef,
  requestedSeatIdx?: number,
): EngineMutationOutcome {
  recordRoomSeat(state, seat.seatId);
  const existingIdx = findSeatIndex(state, seat);
  if (existingIdx >= 0) {
    const existing = state.seats[existingIdx]!;
    existing.connected = true;
    existing.seatId = seat.seatId;
    existing.displayName = seat.displayName || existing.displayName;
    return { ok: false, error: `Already seated at seat ${existingIdx}`, events: [] };
  }

  let targetIdx = -1;
  if (requestedSeatIdx !== undefined) {
    if (!Number.isInteger(requestedSeatIdx) || requestedSeatIdx < 0 || requestedSeatIdx >= state.config.maxSeats) {
      return { ok: false, error: `Invalid seat index: ${requestedSeatIdx}`, events: [] };
    }
    if (state.seats[requestedSeatIdx] !== null) {
      return { ok: false, error: `Seat ${requestedSeatIdx} is occupied`, events: [] };
    }
    targetIdx = requestedSeatIdx;
  } else {
    targetIdx = state.seats.findIndex((s) => s === null);
    if (targetIdx < 0) {
      return { ok: false, error: 'Table is full', events: [] };
    }
  }

  // Restore departed stack if this actor previously stood up so stand_up -> sit_down cannot reset stack or bypass rebuy.
  const actorKey = seat.actorId || seat.seatId;
  const hasDeparted = Object.hasOwn(state.departedStacks, actorKey);
  const initialStack = hasDeparted ? state.departedStacks[actorKey] : state.config.startingStack;
  if (hasDeparted) {
    delete state.departedStacks[actorKey];
  }

  state.seats[targetIdx] = {
    seatIdx: targetIdx,
    seatId: seat.seatId,
    actorId: seat.actorId,
    memberId: seat.memberId,
    displayName: seat.displayName || `Seat ${targetIdx + 1}`,
    kind: seat.kind,
    stack: initialStack,
    holeCards: [],
    inHand: false,
    folded: false,
    allIn: false,
    connected: true,
    streetBet: 0,
    totalContributed: 0,
    hasActedThisStreet: false,
    actedSinceFullRaise: false,
    lastAction: null,
  };

  state.actionSeq++;
  pushLog(state, targetIdx, state.seats[targetIdx]!.displayName, 'sit_down', initialStack);
  return {
    ok: true,
    events: [
      {
        kind: 'seat_joined',
        payload: {
          seatIdx: targetIdx,
          displayName: state.seats[targetIdx]!.displayName,
          kind: seat.kind,
          stack: initialStack,
        },
      },
    ],
  };
}

export function rebuy(state: PokerTableState, seat: RoomSeatRef): EngineMutationOutcome {
  const idx = findSeatIndex(state, seat);
  if (idx < 0) {
    return { ok: false, error: 'You are not seated at the table', events: [] };
  }
  const player = state.seats[idx]!;
  if (isHandActive(state.phase) && player.inHand && !player.folded) {
    return { ok: false, error: 'Cannot rebuy while active in a hand', events: [] };
  }
  if (player.stack > 0) {
    return { ok: false, error: 'Rebuy is only available when stack is 0', events: [] };
  }

  player.stack = state.config.startingStack;
  player.allIn = false;
  state.actionSeq++;
  pushLog(state, idx, player.displayName, 'rebuy', state.config.startingStack);
  return {
    ok: true,
    events: [{ kind: 'seat_rebuy', payload: { seatIdx: idx, amount: state.config.startingStack } }],
  };
}

export function standUp(state: PokerTableState, seat: RoomSeatRef): EngineMutationOutcome {
  const idx = findSeatIndex(state, seat);
  if (idx < 0) {
    return { ok: false, error: 'You are not seated at the table', events: [] };
  }
  const player = state.seats[idx]!;
  const cashedOutStack = player.stack;
  const actorKey = player.actorId || player.seatId;
  state.departedStacks[actorKey] = cashedOutStack;

  const events: Array<{ kind: string; payload: Record<string, unknown> }> = [];

  if (isHandActive(state.phase) && player.inHand) {
    if (player.totalContributed > 0) {
      state.deadContributions.push({
        seatIdx: idx,
        contributed: player.totalContributed,
        folded: true,
      });
    }
    const wasActing = state.actingSeatIdx === idx;
    player.folded = true;
    player.inHand = false;
    player.totalContributed = 0;
    state.seats[idx] = null;
    state.actionSeq++;
    pushLog(state, idx, player.displayName, 'stand_up', cashedOutStack, 'auto-folded');
    events.push({
      kind: 'seat_left',
      payload: { seatIdx: idx, displayName: player.displayName, cashedOutStack },
    });
    if (
      wasActing ||
      livePlayers(state).length <= 1 ||
      shouldAutoRunout(state) ||
      isBettingRoundComplete(state)
    ) {
      advanceAfterAction(state, idx, events);
    }
    return { ok: true, events };
  }

  state.seats[idx] = null;
  state.actionSeq++;
  pushLog(state, idx, player.displayName, 'stand_up', cashedOutStack);
  events.push({
    kind: 'seat_left',
    payload: { seatIdx: idx, displayName: player.displayName, cashedOutStack },
  });
  return { ok: true, events };
}

export function startHand(state: PokerTableState, seat: RoomSeatRef): EngineMutationOutcome {
  if (isHandActive(state.phase)) {
    return { ok: false, error: 'A hand is already in progress', events: [] };
  }

  const requesterIdx = findSeatIndex(state, seat);
  if (requesterIdx < 0) {
    return { ok: false, error: 'Only seated players can start a hand', events: [] };
  }

  const fundedSeats = state.seats.filter((s): s is SeatState => Boolean(s && s.stack > 0));
  if (fundedSeats.length < 2) {
    return { ok: false, error: 'At least 2 seated players with chips are required', events: [] };
  }

  state.handNumber++;
  state.phase = 'preflop';
  state.communityCards = [];
  state.deadContributions = [];
  state.lastResult = null;
  state.deck = createDeckForHand(state);

  for (const s of state.seats) {
    if (!s) continue;
    s.holeCards = [];
    s.streetBet = 0;
    s.totalContributed = 0;
    s.hasActedThisStreet = false;
    s.actedSinceFullRaise = false;
    s.lastAction = null;
    if (s.stack > 0) {
      s.inHand = true;
      s.folded = false;
      s.allIn = false;
    } else {
      s.inHand = false;
      s.folded = true;
      s.allIn = false;
    }
  }

  const startFrom = state.dealerSeatIdx >= 0 ? state.dealerSeatIdx : state.config.maxSeats - 1;
  const dealerIdx = nextSeatClockwise(state, startFrom, (s) => s.inHand)!;
  state.dealerSeatIdx = dealerIdx;

  let sbIdx: number;
  let bbIdx: number;
  if (fundedSeats.length === 2) {
    sbIdx = dealerIdx;
    bbIdx = nextSeatClockwise(state, dealerIdx, (s) => s.inHand)!;
  } else {
    sbIdx = nextSeatClockwise(state, dealerIdx, (s) => s.inHand)!;
    bbIdx = nextSeatClockwise(state, sbIdx, (s) => s.inHand)!;
  }

  state.smallBlindSeatIdx = sbIdx;
  state.bigBlindSeatIdx = bbIdx;

  const dealOrder: SeatState[] = [];
  let cursor = dealerIdx;
  for (let i = 0; i < fundedSeats.length; i++) {
    const nextIdx = nextSeatClockwise(state, cursor, (s) => s.inHand)!;
    dealOrder.push(state.seats[nextIdx]!);
    cursor = nextIdx;
  }
  for (let round = 0; round < 2; round++) {
    for (const player of dealOrder) {
      player.holeCards.push(state.deck.pop()!);
    }
  }

  const sbSeat = state.seats[sbIdx]!;
  const bbSeat = state.seats[bbIdx]!;
  const sbPosted = commitChips(sbSeat, state.config.smallBlind);
  const bbPosted = commitChips(bbSeat, state.config.bigBlind);
  sbSeat.lastAction = sbSeat.allIn ? `All-In SB ${sbPosted}` : `SB ${sbPosted}`;
  bbSeat.lastAction = bbSeat.allIn ? `All-In BB ${bbPosted}` : `BB ${bbPosted}`;

  // TDA rule: in 3+ player hands, even if BB is short all-in (< bigBlind), UTG still faces a full bigBlind bet.
  state.currentBet =
    fundedSeats.length >= 3 ? state.config.bigBlind : Math.max(sbPosted, bbPosted);
  state.lastFullBetLevel = state.currentBet;
  state.lastFullRaiseSize = state.config.bigBlind;

  // Preflop first actor is immediately left of BB (in heads-up, that is dealer/SB; in 3+, UTG).
  const firstActor = nextSeatClockwise(state, bbIdx, (s) => s.inHand && !s.folded && !s.allIn);
  state.actingSeatIdx = firstActor;

  state.actionSeq++;
  pushLog(state, dealerIdx, state.seats[dealerIdx]!.displayName, 'hand_started', state.handNumber);

  const events: Array<{ kind: string; payload: Record<string, unknown> }> = [
    {
      kind: 'hand_started',
      payload: {
        handNumber: state.handNumber,
        dealerSeatIdx: dealerIdx,
        smallBlindSeatIdx: sbIdx,
        bigBlindSeatIdx: bbIdx,
      },
    },
  ];

  if (shouldAutoRunout(state)) {
    runOutToShowdown(state, events);
  } else if (state.actingSeatIdx !== null) {
    events.push({
      kind: 'turn_changed',
      payload: {
        handNumber: state.handNumber,
        actingSeatIdx: state.actingSeatIdx,
        actorId: state.seats[state.actingSeatIdx]!.actorId,
        turn: getTurnToken(state),
      },
    });
  }

  return { ok: true, events };
}

function isBettingRoundComplete(state: PokerTableState): boolean {
  const actionable = actionablePlayers(state);
  if (actionable.length === 0) return true;
  if (actionable.length === 1) {
    return actionable[0].streetBet >= state.currentBet;
  }
  return actionable.every((s) => s.hasActedThisStreet && s.streetBet === state.currentBet);
}

function shouldAutoRunout(state: PokerTableState): boolean {
  const live = livePlayers(state);
  if (live.length <= 1) return false;
  const actionable = actionablePlayers(state);
  if (actionable.length === 0) return true;
  if (actionable.length === 1 && actionable[0].streetBet >= state.currentBet) return true;
  return false;
}

function finishByFold(
  state: PokerTableState,
  winner: SeatState,
  events: Array<{ kind: string; payload: Record<string, unknown> }>,
): void {
  const potTotal = getPotTotal(state);
  winner.stack += potTotal;

  for (const s of state.seats) {
    if (!s) continue;
    s.streetBet = 0;
    s.totalContributed = 0;
    s.inHand = false;
  }
  state.deadContributions = [];
  state.currentBet = 0;
  state.lastFullBetLevel = 0;
  state.actingSeatIdx = null;
  state.phase = 'showdown';

  state.lastResult = {
    handNumber: state.handNumber,
    endedByFold: true,
    payouts: [{ potIndex: 0, amount: potTotal, winners: [{ seatIdx: winner.seatIdx, share: potTotal }] }],
    uncalledReturns: [],
    winners: [
      {
        seatIdx: winner.seatIdx,
        displayName: winner.displayName,
        holeCards: null,
        hand: null,
        wonAmount: potTotal,
      },
    ],
    revealedSeats: [],
  };

  pushLog(state, winner.seatIdx, winner.displayName, 'win_by_fold', potTotal);
  events.push({
    kind: 'showdown',
    payload: {
      handNumber: state.handNumber,
      endedByFold: true,
      winners: [{ seatIdx: winner.seatIdx, displayName: winner.displayName, wonAmount: potTotal }],
    },
  });
}

function resolveShowdown(
  state: PokerTableState,
  events: Array<{ kind: string; payload: Record<string, unknown> }>,
): void {
  const live = livePlayers(state);
  if (live.length === 1) {
    finishByFold(state, live[0], events);
    return;
  }

  const evalsBySeat: Record<number, HandEvaluation> = {};
  const scoresBySeat: Record<number, number> = {};
  for (const p of live) {
    const ev = evaluateBestHand([...p.holeCards, ...state.communityCards]);
    evalsBySeat[p.seatIdx] = ev;
    scoresBySeat[p.seatIdx] = ev.score;
  }

  const contributions = allPotContributions(state);
  const settlement = settlePots(contributions, scoresBySeat, state.dealerSeatIdx, state.config.maxSeats);

  // Credit both pot winnings and uncalled returns to stacks for strict chip conservation.
  for (const [seatIdxStr, totalCredit] of Object.entries(settlement.totalsBySeat)) {
    const idx = Number(seatIdxStr);
    const seat = state.seats[idx];
    if (seat) {
      seat.stack += totalCredit;
    }
  }

  // Only actual pot payouts count in winners[] (never uncalled excess returned to the bettor).
  const revealedSeats = live.map((p) => p.seatIdx).sort((a, b) => a - b);
  const winners: ShowdownSeatSummary[] = [];
  for (const p of live) {
    const wonAmount = settlement.wonBySeat[p.seatIdx] ?? 0;
    if (wonAmount > 0) {
      winners.push({
        seatIdx: p.seatIdx,
        displayName: p.displayName,
        holeCards: [...p.holeCards],
        hand: evalsBySeat[p.seatIdx],
        wonAmount,
      });
    }
  }
  winners.sort((a, b) => b.wonAmount - a.wonAmount);

  for (const s of state.seats) {
    if (!s) continue;
    s.streetBet = 0;
    s.totalContributed = 0;
    s.inHand = false;
  }
  state.deadContributions = [];
  state.currentBet = 0;
  state.lastFullBetLevel = 0;
  state.actingSeatIdx = null;
  state.phase = 'showdown';

  state.lastResult = {
    handNumber: state.handNumber,
    endedByFold: false,
    payouts: settlement.payouts,
    uncalledReturns: settlement.uncalledReturns,
    winners,
    revealedSeats,
  };

  for (const w of winners) {
    pushLog(state, w.seatIdx, w.displayName, 'showdown_win', w.wonAmount, w.hand?.label);
  }
  events.push({
    kind: 'showdown',
    payload: {
      handNumber: state.handNumber,
      endedByFold: false,
      winners: winners.map((w) => ({
        seatIdx: w.seatIdx,
        displayName: w.displayName,
        wonAmount: w.wonAmount,
        handLabel: w.hand?.label ?? null,
      })),
    },
  });
}

function dealNextStreet(
  state: PokerTableState,
  events: Array<{ kind: string; payload: Record<string, unknown> }>,
): void {
  for (const s of state.seats) {
    if (!s) continue;
    s.streetBet = 0;
    s.hasActedThisStreet = false;
    s.actedSinceFullRaise = false;
    if (s.inHand && !s.folded && !s.allIn) {
      s.lastAction = null;
    }
  }
  state.currentBet = 0;
  state.lastFullBetLevel = 0;
  state.lastFullRaiseSize = state.config.bigBlind;

  // Burn 1 card before each community street per standard casino procedure.
  state.deck.pop();
  if (state.phase === 'preflop') {
    state.phase = 'flop';
    state.communityCards.push(state.deck.pop()!, state.deck.pop()!, state.deck.pop()!);
  } else if (state.phase === 'flop') {
    state.phase = 'turn';
    state.communityCards.push(state.deck.pop()!);
  } else if (state.phase === 'turn') {
    state.phase = 'river';
    state.communityCards.push(state.deck.pop()!);
  }

  pushLog(state, null, 'Dealer', `deal_${state.phase}`, undefined, state.communityCards.join(' '));
  events.push({
    kind: 'street_dealt',
    payload: {
      handNumber: state.handNumber,
      phase: state.phase,
      communityCards: [...state.communityCards],
    },
  });
}

function runOutToShowdown(
  state: PokerTableState,
  events: Array<{ kind: string; payload: Record<string, unknown> }>,
): void {
  while (state.phase !== 'river' && state.phase !== 'showdown') {
    dealNextStreet(state, events);
  }
  resolveShowdown(state, events);
}

function advanceAfterAction(
  state: PokerTableState,
  lastActorIdx: number,
  events: Array<{ kind: string; payload: Record<string, unknown> }>,
): void {
  const live = livePlayers(state);
  if (live.length === 1) {
    finishByFold(state, live[0], events);
    return;
  }

  if (shouldAutoRunout(state)) {
    runOutToShowdown(state, events);
    return;
  }

  if (isBettingRoundComplete(state)) {
    if (state.phase === 'river') {
      resolveShowdown(state, events);
      return;
    }
    dealNextStreet(state, events);
    const firstPostFlop = nextSeatClockwise(state, state.dealerSeatIdx, (s) => s.inHand && !s.folded && !s.allIn);
    state.actingSeatIdx = firstPostFlop;
    if (firstPostFlop !== null) {
      events.push({
        kind: 'turn_changed',
        payload: {
          handNumber: state.handNumber,
          actingSeatIdx: firstPostFlop,
          actorId: state.seats[firstPostFlop]!.actorId,
          turn: getTurnToken(state),
        },
      });
    }
    return;
  }

  const nextActor = nextSeatClockwise(
    state,
    lastActorIdx,
    (s) => s.inHand && !s.folded && !s.allIn && (!s.hasActedThisStreet || s.streetBet < state.currentBet),
  );
  state.actingSeatIdx = nextActor;
  if (nextActor !== null) {
    events.push({
      kind: 'turn_changed',
      payload: {
        handNumber: state.handNumber,
        actingSeatIdx: nextActor,
        actorId: state.seats[nextActor]!.actorId,
        turn: getTurnToken(state),
      },
    });
  }
}

function updateBettingEscalation(state: PokerTableState, actorIdx: number, newStreetBet: number): void {
  if (newStreetBet <= state.currentBet) return;
  const prevBet = state.currentBet;
  state.currentBet = newStreetBet;

  // TDA rule: consecutive short all-ins whose cumulative increase over lastFullBetLevel reaches
  // lastFullRaiseSize reopen raising for previously-acted players.
  const cumulativeIncrement = newStreetBet - state.lastFullBetLevel;
  const isFullRaise =
    prevBet === 0
      ? newStreetBet >= state.config.bigBlind
      : cumulativeIncrement >= state.lastFullRaiseSize;

  if (isFullRaise) {
    state.lastFullRaiseSize = Math.max(state.config.bigBlind, cumulativeIncrement);
    state.lastFullBetLevel = newStreetBet;
    for (const other of state.seats) {
      if (other && other.seatIdx !== actorIdx && other.inHand && !other.folded && !other.allIn) {
        other.actedSinceFullRaise = false;
      }
    }
  }
}

export interface PlayerActionOptions {
  turn?: string;
  amount?: number;
}

export function getRaiseBounds(
  state: PokerTableState,
  player: SeatState,
): { canRaise: boolean; minRaise: number; maxRaise: number } {
  const maxRaise = player.streetBet + player.stack;
  const toCall = Math.max(0, state.currentBet - player.streetBet);
  if (player.stack <= toCall) {
    return { canRaise: false, minRaise: maxRaise, maxRaise };
  }
  if (player.actedSinceFullRaise) {
    return { canRaise: false, minRaise: maxRaise, maxRaise };
  }
  const otherLive = livePlayers(state).filter((s) => s.seatIdx !== player.seatIdx);
  const anyOtherHasChips = otherLive.some((s) => !s.allIn);
  if (!anyOtherHasChips && maxRaise > state.currentBet) {
    return { canRaise: false, minRaise: maxRaise, maxRaise };
  }

  const minFullTarget =
    state.currentBet === 0 ? state.config.bigBlind : state.currentBet + state.lastFullRaiseSize;
  const minRaise = Math.min(maxRaise, minFullTarget);
  return { canRaise: maxRaise > state.currentBet, minRaise, maxRaise };
}

export function applyBettingAction(
  state: PokerTableState,
  seat: RoomSeatRef,
  action: 'fold' | 'check' | 'call' | 'raise' | 'all_in',
  options: PlayerActionOptions = {},
): EngineMutationOutcome {
  if (!isHandActive(state.phase)) {
    return { ok: false, error: 'No hand is currently in progress', events: [] };
  }

  const expectedTurn = getTurnToken(state);
  if (options.turn !== undefined && options.turn !== expectedTurn) {
    return {
      ok: false,
      error: `stale_turn: expected ${expectedTurn}, got ${options.turn}`,
      events: [],
    };
  }

  const idx = findSeatIndex(state, seat);
  if (idx < 0) {
    return { ok: false, error: 'You are not seated at the table', events: [] };
  }
  if (state.actingSeatIdx !== idx) {
    return { ok: false, error: `Not your turn (acting seat is ${state.actingSeatIdx})`, events: [] };
  }

  const player = state.seats[idx]!;
  const toCall = Math.max(0, state.currentBet - player.streetBet);
  const events: Array<{ kind: string; payload: Record<string, unknown> }> = [];

  if (action === 'fold') {
    player.folded = true;
    player.hasActedThisStreet = true;
    player.actedSinceFullRaise = true;
    player.lastAction = 'Fold';
    state.actionSeq++;
    pushLog(state, idx, player.displayName, 'fold');
    events.push({ kind: 'player_acted', payload: { seatIdx: idx, action: 'fold' } });
    advanceAfterAction(state, idx, events);
    return { ok: true, events };
  }

  if (action === 'check') {
    if (toCall > 0) {
      return { ok: false, error: `Cannot check facing a bet of ${toCall} to call`, events: [] };
    }
    player.hasActedThisStreet = true;
    player.actedSinceFullRaise = true;
    player.lastAction = 'Check';
    state.actionSeq++;
    pushLog(state, idx, player.displayName, 'check');
    events.push({ kind: 'player_acted', payload: { seatIdx: idx, action: 'check' } });
    advanceAfterAction(state, idx, events);
    return { ok: true, events };
  }

  if (action === 'call') {
    if (toCall <= 0) {
      return { ok: false, error: 'Nothing to call; use check instead', events: [] };
    }
    const paid = commitChips(player, toCall);
    player.hasActedThisStreet = true;
    player.actedSinceFullRaise = true;
    player.lastAction = player.allIn ? `All-In ${player.streetBet}` : `Call ${paid}`;
    state.actionSeq++;
    pushLog(state, idx, player.displayName, 'call', paid);
    events.push({ kind: 'player_acted', payload: { seatIdx: idx, action: 'call', amount: paid } });
    advanceAfterAction(state, idx, events);
    return { ok: true, events };
  }

  if (action === 'all_in') {
    if (player.stack <= 0) {
      return { ok: false, error: 'No chips left to go all-in', events: [] };
    }
    if (player.stack > toCall && !getRaiseBounds(state, player).canRaise) {
      return { ok: false, error: 'Raising is locked after a short all-in; you may only call or fold', events: [] };
    }
    const paid = commitChips(player, player.stack);
    const newStreetBet = player.streetBet;
    updateBettingEscalation(state, idx, newStreetBet);

    player.hasActedThisStreet = true;
    player.actedSinceFullRaise = true;
    player.lastAction = `All-In ${newStreetBet}`;
    state.actionSeq++;
    pushLog(state, idx, player.displayName, 'all_in', newStreetBet);
    events.push({ kind: 'player_acted', payload: { seatIdx: idx, action: 'all_in', amount: newStreetBet, paid } });
    advanceAfterAction(state, idx, events);
    return { ok: true, events };
  }

  const bounds = getRaiseBounds(state, player);
  if (!bounds.canRaise) {
    return { ok: false, error: 'Raising is not allowed in the current betting state', events: [] };
  }
  const targetAmount = options.amount;
  if (typeof targetAmount !== 'number' || !Number.isInteger(targetAmount)) {
    return { ok: false, error: 'Raise amount must be an integer (target total bet for this street)', events: [] };
  }
  if (targetAmount < bounds.minRaise || targetAmount > bounds.maxRaise) {
    return {
      ok: false,
      error: `Raise target ${targetAmount} out of legal range [${bounds.minRaise}, ${bounds.maxRaise}]`,
      events: [],
    };
  }

  const prevBet = state.currentBet;
  const deltaToPutIn = targetAmount - player.streetBet;
  const paid = commitChips(player, deltaToPutIn);
  const newStreetBet = player.streetBet;
  updateBettingEscalation(state, idx, newStreetBet);

  player.hasActedThisStreet = true;
  player.actedSinceFullRaise = true;
  player.lastAction = player.allIn
    ? `All-In ${newStreetBet}`
    : prevBet === 0
      ? `Bet ${newStreetBet}`
      : `Raise ${newStreetBet}`;
  state.actionSeq++;
  pushLog(state, idx, player.displayName, 'raise', newStreetBet);
  events.push({ kind: 'player_acted', payload: { seatIdx: idx, action: 'raise', amount: newStreetBet, paid } });
  advanceAfterAction(state, idx, events);
  return { ok: true, events };
}

export function projectForSeat(state: PokerTableState, seat: RoomSeatRef): SeatProjection {
  const mySeatIdx = findSeatIndex(state, seat);
  const revealedSet = new Set<number>(state.lastResult?.revealedSeats ?? []);
  const showdownHandBySeat = new Map<number, HandEvaluation>();
  if (state.phase === 'showdown' && state.lastResult && !state.lastResult.endedByFold) {
    for (const seatIdx of revealedSet) {
      const s = state.seats[seatIdx];
      if (s && s.holeCards.length === 2 && state.communityCards.length === 5) {
        showdownHandBySeat.set(seatIdx, evaluateBestHand([...s.holeCards, ...state.communityCards]));
      }
    }
  }

  const publicSeats: Array<PublicSeatView | null> = state.seats.map((s) => {
    if (!s) return null;
    const isSelf = mySeatIdx === s.seatIdx;
    const revealCards = isSelf || (state.phase === 'showdown' && revealedSet.has(s.seatIdx));
    return {
      seatIdx: s.seatIdx,
      seatId: s.seatId,
      actorId: s.actorId,
      memberId: s.memberId,
      displayName: s.displayName,
      kind: s.kind,
      isSelf,
      stack: s.stack,
      holeCards: revealCards && s.holeCards.length > 0 ? [...s.holeCards] : null,
      cardCount: s.holeCards.length,
      inHand: s.inHand,
      folded: s.folded,
      allIn: s.allIn,
      connected: s.connected,
      streetBet: s.streetBet,
      totalContributed: s.totalContributed,
      isDealer: state.dealerSeatIdx === s.seatIdx,
      isSmallBlind: state.smallBlindSeatIdx === s.seatIdx,
      isBigBlind: state.bigBlindSeatIdx === s.seatIdx,
      isActing: state.actingSeatIdx === s.seatIdx,
      lastAction: s.lastAction,
      showdownHand: showdownHandBySeat.get(s.seatIdx) ?? null,
    };
  });

  const me = mySeatIdx >= 0 ? state.seats[mySeatIdx] : null;
  const myHoleCards = me && me.holeCards.length > 0 ? [...me.holeCards] : null;
  let myBestHand: HandEvaluation | null = null;
  if (myHoleCards && myHoleCards.length + state.communityCards.length >= 5) {
    myBestHand = evaluateBestHand([...myHoleCards, ...state.communityCards]);
  }

  const { pots } = buildSidePots(allPotContributions(state));
  const potTotal = getPotTotal(state);
  const toCall = me && isHandActive(state.phase) && me.inHand && !me.folded
    ? Math.max(0, state.currentBet - me.streetBet)
    : 0;

  let minRaise: number | null = null;
  let maxRaise: number | null = null;
  const legalActions: LegalActionDescriptor[] = [];

  if (!me) {
    const openSeats = state.seats
      .map((s, i) => (s === null ? i : -1))
      .filter((i) => i >= 0);
    if (openSeats.length > 0) {
      const actorKey = seat.actorId || seat.seatId;
      const sitStack = Object.hasOwn(state.departedStacks, actorKey)
        ? state.departedStacks[actorKey]
        : state.config.startingStack;
      legalActions.push({
        action: 'sit_down',
        description: 'Take an open seat at the poker table.',
        constraints: { openSeats, startingStack: sitStack },
      });
    }
  } else {
    if (!isHandActive(state.phase)) {
      if (me.stack === 0) {
        legalActions.push({
          action: 'rebuy',
          description: 'Rebuy a fresh starting stack of chips.',
          constraints: { amount: state.config.startingStack },
        });
      }
      const fundedCount = state.seats.filter((s) => s !== null && s.stack > 0).length;
      if (fundedCount >= 2) {
        legalActions.push({
          action: 'start_hand',
          description: "Deal the next hand of No-Limit Texas Hold'em.",
          constraints: { fundedPlayers: fundedCount },
        });
      }
    } else if (state.actingSeatIdx === me.seatIdx) {
      legalActions.push({
        action: 'fold',
        description: 'Forfeit your hand and any chips already committed to the pot.',
      });

      if (toCall === 0) {
        legalActions.push({
          action: 'check',
          description: 'Pass the action without betting.',
        });
      } else {
        const callAmount = Math.min(toCall, me.stack);
        legalActions.push({
          action: 'call',
          description: `Match the current bet by putting in ${callAmount} chips.`,
          constraints: {
            callAmount,
            isAllIn: callAmount === me.stack,
            potTotal,
          },
        });
      }

      const bounds = getRaiseBounds(state, me);
      if (bounds.canRaise) {
        minRaise = bounds.minRaise;
        maxRaise = bounds.maxRaise;
        legalActions.push({
          action: 'raise',
          description:
            state.currentBet === 0
              ? `Open the betting on this street (target total bet between ${bounds.minRaise} and ${bounds.maxRaise}).`
              : `Raise the current street bet to a total between ${bounds.minRaise} and ${bounds.maxRaise}.`,
          constraints: {
            minRaise: bounds.minRaise,
            maxRaise: bounds.maxRaise,
            currentBet: state.currentBet,
            minIncrement: state.lastFullRaiseSize,
            potTotal,
          },
        });
      }

      if (me.stack > 0 && (bounds.canRaise || me.stack <= toCall)) {
        legalActions.push({
          action: 'all_in',
          description: `Commit all remaining ${me.stack} chips (total street bet ${me.streetBet + me.stack}).`,
          constraints: {
            allInAmount: me.stack,
            targetStreetBet: me.streetBet + me.stack,
          },
        });
      }
    }

    legalActions.push({
      action: 'stand_up',
      description: 'Leave your seat (automatically folds if you are in an active hand).',
    });
  }

  const turn = getTurnToken(state);
  const safeLastResult: HandResultSummary | null = state.lastResult
    ? {
        ...state.lastResult,
        payouts: state.lastResult.payouts.map((p) => ({
          potIndex: p.potIndex,
          amount: p.amount,
          winners: p.winners.map((w) => ({ ...w })),
        })),
        uncalledReturns: state.lastResult.uncalledReturns.map((r) => ({ ...r })),
        winners: state.lastResult.winners.map((w) => ({
          ...w,
          holeCards: w.holeCards ? [...w.holeCards] : null,
          hand: w.hand ? { ...w.hand, bestFive: [...w.hand.bestFive], tiebreakers: [...w.hand.tiebreakers] } : null,
        })),
        revealedSeats: [...state.lastResult.revealedSeats],
      }
    : null;

  return {
    view: {
      handNumber: state.handNumber,
      phase: state.phase,
      turn,
      blinds: {
        smallBlind: state.config.smallBlind,
        bigBlind: state.config.bigBlind,
      },
      startingStack: state.config.startingStack,
      maxSeats: state.config.maxSeats,
      dealerSeatIdx: state.dealerSeatIdx,
      actingSeatIdx: state.actingSeatIdx,
      mySeatIdx: mySeatIdx >= 0 ? mySeatIdx : null,
      myHoleCards,
      myBestHand,
      communityCards: [...state.communityCards],
      potTotal,
      pots,
      currentBet: state.currentBet,
      toCall,
      minRaise,
      maxRaise,
      seats: publicSeats,
      lastResult: safeLastResult,
      recentLog: state.actionLog.slice(-12).map((e) => ({ ...e })),
    },
    legalActions,
    turn,
  };
}
