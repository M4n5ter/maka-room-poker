import { decideBotAction, pickNextBotIdentity } from './bot.ts';
import { createSeededRng, createShuffledDeck, type CardCode, type RngFn } from './cards.ts';
import { evaluateBestHand, type HandEvaluation } from './evaluator.ts';
import { buildSidePots, settlePots, type PotContribution, type PotPayoutEntry, type SidePot } from './pots.ts';

export type SeatKind = 'human' | 'agent';
export type BotStyle = 'maniac' | 'tight_shark' | 'calling_station' | 'tricky_pro';

export interface TokenPrizeModelRef {
  connectionId?: string;
  modelId: string;
  label: string;
}

export type TokenPrizeStatus = 'pledged' | 'revoking' | 'unlocked' | 'claimed' | 'revoked';
export type RevokePrizePhase = 'begin' | 'commit' | 'abort';

export interface TokenPrizeRecord {
  prizeId: string;
  shareId: string;
  sponsorActorId: string;
  sponsorSeatId: string;
  sponsorName: string;
  label: string;
  models: TokenPrizeModelRef[];
  tokenLimit: number;
  // SECRET: stripped by projectForSeat for everyone except the assigned winner after hand settlement.
  inviteToken: string;
  status: TokenPrizeStatus;
  handNumber: number | null;
  winnerSeatIndices: number[];
  winnerNames: string[];
  assignedWinnerActorId: string | null;
  assignedWinnerName: string | null;
  claimedByActorId: string | null;
  claimedByName: string | null;
  createdAtSeq: number;
  updatedAtSeq: number;
}

export interface PublicTokenPrizeView {
  prizeId: string;
  shareId: string;
  sponsorActorId: string;
  sponsorName: string;
  label: string;
  models: TokenPrizeModelRef[];
  tokenLimit: number;
  status: TokenPrizeStatus;
  isMySponsor: boolean;
  canEscalate: boolean;
  canRevoke: boolean;
  canClaim: boolean;
  winnerSeatIndices: number[];
  winnerNames: string[];
  assignedWinnerActorId: string | null;
  assignedWinnerName: string | null;
  claimedByName: string | null;
  inviteToken?: string;
}

export interface TokenPrizePoolView {
  totalPledgedTokens: number;
  totalClaimableTokens: number;
  pendingClaimCount: number;
  pendingClaimTokens: number;
  pledgedCount: number;
  prizes: PublicTokenPrizeView[];
  claimablePrizes: PublicTokenPrizeView[];
}

export interface SpeechBubbleState {
  text: string;
  atSeq: number;
}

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
  isBot: boolean;
  botStyle: BotStyle | null;
  speechBubble: SpeechBubbleState | null;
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
  prizes: TokenPrizeRecord[];
  rngCounter: number;
  botCounter: number;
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
  isBot: boolean;
  botStyle: BotStyle | null;
  speechBubble: SpeechBubbleState | null;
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
  prizePool: TokenPrizePoolView;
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
    prizes: [],
    rngCounter: 0,
    botCounter: 0,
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
    const wasDisconnected = !existing.connected;
    existing.connected = true;
    existing.seatId = seat.seatId;
    existing.memberId = seat.memberId;
    existing.displayName = seat.displayName || existing.displayName;
    existing.kind = seat.kind;
    // Never increment actionSeq on join/reconnect: keeps Observe -> Act turn tokens valid.
    if (wasDisconnected) {
      return {
        ok: true,
        events: [{ kind: 'seat_reconnected', payload: { seatIdx: idx, displayName: existing.displayName } }],
      };
    }
    return { ok: true, events: [] };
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
  if (!existing.connected) {
    return { ok: true, events: [] };
  }
  existing.connected = false;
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
    const occupant = state.seats[requestedSeatIdx];
    if (occupant !== null) {
      if (occupant.isBot && !isHandActive(state.phase)) {
        state.seats[requestedSeatIdx] = null;
      } else {
        return { ok: false, error: `Seat ${requestedSeatIdx} is occupied`, events: [] };
      }
    }
    targetIdx = requestedSeatIdx;
  } else {
    targetIdx = state.seats.findIndex((s) => s === null);
    if (targetIdx < 0 && !isHandActive(state.phase)) {
      const idleBotIdx = state.seats.findIndex((s) => s !== null && s.isBot);
      if (idleBotIdx >= 0) {
        state.seats[idleBotIdx] = null;
        targetIdx = idleBotIdx;
      }
    }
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
    isBot: false,
    botStyle: null,
    speechBubble: null,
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

export function addBot(
  state: PokerTableState,
  _seat: RoomSeatRef,
  options: { seatIdx?: number; name?: string; style?: BotStyle } = {},
): EngineMutationOutcome {
  let targetIdx = -1;
  if (options.seatIdx !== undefined) {
    if (!Number.isInteger(options.seatIdx) || options.seatIdx < 0 || options.seatIdx >= state.config.maxSeats) {
      return { ok: false, error: `Invalid seat index: ${options.seatIdx}`, events: [] };
    }
    if (state.seats[options.seatIdx] !== null) {
      return { ok: false, error: `Seat ${options.seatIdx} is occupied`, events: [] };
    }
    targetIdx = options.seatIdx;
  } else {
    targetIdx = state.seats.findIndex((s) => s === null);
    if (targetIdx < 0) {
      return { ok: false, error: 'Table is full', events: [] };
    }
  }

  state.botCounter++;
  const botId = `bot-${state.botCounter}`;
  const { name, style } = pickNextBotIdentity(state, options.name, options.style);
  const stack = state.config.startingStack;

  state.seats[targetIdx] = {
    seatIdx: targetIdx,
    seatId: `space:${botId}`,
    actorId: `actor:${botId}`,
    memberId: `member:${botId}`,
    displayName: name,
    kind: 'agent',
    stack,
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
    isBot: true,
    botStyle: style,
    speechBubble: { text: 'Ready to flop! 🤖', atSeq: state.actionSeq },
  };

  if (!isHandActive(state.phase)) {
    state.actionSeq++;
  }
  pushLog(state, targetIdx, name, 'add_bot', stack, style);
  return {
    ok: true,
    events: [
      {
        kind: 'seat_joined',
        payload: { seatIdx: targetIdx, displayName: name, kind: 'agent', isBot: true, botStyle: style, stack },
      },
    ],
  };
}

export function removeBot(
  state: PokerTableState,
  _seat: RoomSeatRef,
  seatIdx: number,
): EngineMutationOutcome {
  if (isHandActive(state.phase)) {
    return { ok: false, error: 'Cannot remove a bot while a hand is in progress', events: [] };
  }
  if (!Number.isInteger(seatIdx) || seatIdx < 0 || seatIdx >= state.config.maxSeats) {
    return { ok: false, error: `Invalid seat index: ${seatIdx}`, events: [] };
  }
  const occupant = state.seats[seatIdx];
  if (!occupant || !occupant.isBot) {
    return { ok: false, error: `Seat ${seatIdx} does not hold a built-in bot`, events: [] };
  }
  state.seats[seatIdx] = null;
  state.actionSeq++;
  pushLog(state, seatIdx, occupant.displayName, 'remove_bot', occupant.stack);
  return {
    ok: true,
    events: [{ kind: 'seat_left', payload: { seatIdx, displayName: occupant.displayName, isBot: true } }],
  };
}

export function stepBot(state: PokerTableState, turn?: string): EngineMutationOutcome {
  if (!isHandActive(state.phase)) {
    return { ok: false, error: 'No hand is currently in progress', events: [] };
  }
  const expectedTurn = getTurnToken(state);
  if (turn !== undefined && turn !== expectedTurn) {
    return { ok: false, error: `stale_turn: expected ${expectedTurn}, got ${turn}`, events: [] };
  }
  if (state.actingSeatIdx === null) {
    return { ok: false, error: 'No player is currently acting', events: [] };
  }
  const bot = state.seats[state.actingSeatIdx];
  if (!bot || !bot.isBot) {
    return { ok: false, error: 'Acting seat is not a built-in bot', events: [] };
  }
  const toCall = Math.max(0, state.currentBet - bot.streetBet);
  const bounds = getRaiseBounds(state, bot);
  const potTotal = getPotTotal(state);
  const rng = createRngForState(state);
  const decision = decideBotAction(state, bot, bounds, toCall, potTotal, rng());
  const botRef: RoomSeatRef = {
    seatId: bot.seatId,
    actorId: bot.actorId,
    memberId: bot.memberId,
    displayName: bot.displayName,
    kind: 'agent',
  };
  return applyBettingAction(state, botRef, decision.action, {
    turn: expectedTurn,
    amount: decision.amount,
    say: decision.say,
  });
}

function createRngForState(state: PokerTableState): RngFn {
  if (state.config.seed !== null) {
    const stepSeed = (state.config.seed + state.handNumber * 1009 + ++state.rngCounter * 7919) >>> 0;
    return createSeededRng(stepSeed);
  }
  return Math.random;
}

export function tableTalk(
  state: PokerTableState,
  seat: RoomSeatRef,
  rawText: string,
): EngineMutationOutcome {
  const idx = findSeatIndex(state, seat);
  if (idx < 0) {
    return { ok: false, error: 'You are not seated at the table', events: [] };
  }
  const cleaned = rawText.replace(/\s+/g, ' ').trim().slice(0, 48);
  if (!cleaned) {
    return { ok: false, error: 'Message cannot be empty', events: [] };
  }
  const player = state.seats[idx]!;
  player.speechBubble = { text: cleaned, atSeq: state.actionSeq };
  return {
    ok: true,
    events: [{ kind: 'table_talk', payload: { seatIdx: idx, displayName: player.displayName, text: cleaned } }],
  };
}

export function pledgePrize(
  state: PokerTableState,
  seat: RoomSeatRef,
  input: {
    shareId: string;
    label?: string;
    models: TokenPrizeModelRef[];
    tokenLimit: number;
    inviteToken: string;
  },
): EngineMutationOutcome {
  recordRoomSeat(state, seat.seatId);
  const shareId = typeof input.shareId === 'string' ? input.shareId.trim() : '';
  const inviteToken = typeof input.inviteToken === 'string' ? input.inviteToken.trim() : '';
  if (!shareId) {
    return { ok: false, error: 'shareId is required', events: [] };
  }
  if (!inviteToken) {
    return { ok: false, error: 'inviteToken is required', events: [] };
  }
  if (!Number.isSafeInteger(input.tokenLimit) || input.tokenLimit <= 0) {
    return { ok: false, error: 'tokenLimit must be a positive integer', events: [] };
  }
  if (!Array.isArray(input.models) || input.models.length === 0) {
    return { ok: false, error: 'At least one model must be specified', events: [] };
  }
  const sponsorActorIdCheck = seat.actorId || seat.seatId;
  const existing = state.prizes.find((p) => p.shareId === shareId && p.status !== 'revoked');
  if (existing) {
    // Idempotent retry convergence for the same sponsor & shareId.
    if (existing.status === 'pledged' && existing.sponsorActorId === sponsorActorIdCheck) {
      if (input.tokenLimit > existing.tokenLimit) {
        existing.tokenLimit = input.tokenLimit;
        existing.updatedAtSeq = state.actionSeq;
      }
      return { ok: true, events: [] };
    }
    return { ok: false, error: `Prize for shareId "${shareId}" is already pledged`, events: [] };
  }

  const sanitizedModels: TokenPrizeModelRef[] = input.models
    .filter((m) => m && typeof m.modelId === 'string' && m.modelId.trim().length > 0)
    .map((m) => ({
      ...(typeof m.connectionId === 'string' && m.connectionId ? { connectionId: m.connectionId } : {}),
      modelId: m.modelId.trim(),
      label: typeof m.label === 'string' && m.label.trim() ? m.label.trim().slice(0, 48) : m.modelId.trim(),
    }));
  if (sanitizedModels.length === 0) {
    return { ok: false, error: 'At least one valid model is required', events: [] };
  }

  const sponsorActorId = seat.actorId || seat.seatId;
  const sponsorName = seat.displayName || 'Sponsor';
  const label =
    typeof input.label === 'string' && input.label.trim()
      ? input.label.trim().slice(0, 64)
      : sanitizedModels.map((m) => m.label).join(' + ').slice(0, 64);

  const record: TokenPrizeRecord = {
    prizeId: shareId,
    shareId,
    sponsorActorId,
    sponsorSeatId: seat.seatId,
    sponsorName,
    label,
    models: sanitizedModels,
    tokenLimit: input.tokenLimit,
    inviteToken,
    status: 'pledged',
    handNumber: null,
    winnerSeatIndices: [],
    winnerNames: [],
    assignedWinnerActorId: null,
    assignedWinnerName: null,
    claimedByActorId: null,
    claimedByName: null,
    createdAtSeq: state.actionSeq,
    updatedAtSeq: state.actionSeq,
  };
  state.prizes.push(record);
  const totalPledgedTokens = state.prizes
    .filter((p) => p.status === 'pledged')
    .reduce((sum, p) => sum + p.tokenLimit, 0);

  pushLog(state, findSeatIndex(state, seat) >= 0 ? findSeatIndex(state, seat) : null, sponsorName, 'pledge_prize', input.tokenLimit, label);
  return {
    ok: true,
    events: [
      {
        kind: 'prize_pledged',
        payload: {
          prizeId: record.prizeId,
          shareId: record.shareId,
          sponsorName,
          label,
          tokenLimit: record.tokenLimit,
          totalPledgedTokens,
        },
      },
    ],
  };
}

export function escalatePrize(
  state: PokerTableState,
  seat: RoomSeatRef,
  input: { shareId: string; newTokenLimit: number },
): EngineMutationOutcome {
  const shareId = typeof input.shareId === 'string' ? input.shareId.trim() : '';
  const prize = state.prizes.find((p) => p.shareId === shareId);
  if (!prize) {
    return { ok: false, error: `Prize "${shareId}" not found`, events: [] };
  }
  if (prize.status !== 'pledged' && prize.status !== 'unlocked') {
    return { ok: false, error: 'Only pledged or unlocked prizes can update their token limit', events: [] };
  }
  const actorId = seat.actorId || seat.seatId;
  if (prize.sponsorActorId !== actorId) {
    return { ok: false, error: 'Only the original sponsor can escalate this prize', events: [] };
  }
  if (!Number.isSafeInteger(input.newTokenLimit) || input.newTokenLimit < prize.tokenLimit) {
    return {
      ok: false,
      error: `newTokenLimit must be strictly greater than current limit (${prize.tokenLimit})`,
      events: [],
    };
  }
  if (input.newTokenLimit === prize.tokenLimit) {
    // Already converged to requested limit (idempotent retry).
    return { ok: true, events: [] };
  }

  const oldTokenLimit = prize.tokenLimit;
  const delta = input.newTokenLimit - oldTokenLimit;
  prize.tokenLimit = input.newTokenLimit;
  prize.updatedAtSeq = state.actionSeq;

  const totalPledgedTokens = state.prizes
    .filter((p) => p.status === 'pledged')
    .reduce((sum, p) => sum + p.tokenLimit, 0);

  pushLog(
    state,
    findSeatIndex(state, seat) >= 0 ? findSeatIndex(state, seat) : null,
    prize.sponsorName,
    'escalate_prize',
    delta,
    prize.label,
  );
  return {
    ok: true,
    events: [
      {
        kind: 'prize_escalated',
        payload: {
          prizeId: prize.prizeId,
          shareId: prize.shareId,
          sponsorName: prize.sponsorName,
          label: prize.label,
          oldTokenLimit,
          newTokenLimit: prize.tokenLimit,
          delta,
          totalPledgedTokens,
        },
      },
    ],
  };
}

export function claimPrize(
  state: PokerTableState,
  seat: RoomSeatRef,
  input: { shareId: string },
): EngineMutationOutcome {
  const shareId = typeof input.shareId === 'string' ? input.shareId.trim() : '';
  const prize = state.prizes.find((p) => p.shareId === shareId);
  if (!prize) {
    return { ok: false, error: `Prize "${shareId}" not found`, events: [] };
  }
  const actorId = seat.actorId || seat.seatId;
  if (prize.status === 'claimed' && prize.claimedByActorId === actorId) {
    // Idempotent retry convergence when winner already claimed this shareId.
    return { ok: true, events: [] };
  }
  if (prize.status !== 'unlocked') {
    return { ok: false, error: 'Prize is not unlocked for claiming', events: [] };
  }
  if (prize.assignedWinnerActorId !== actorId) {
    return { ok: false, error: 'Only the winning seat assigned to this prize can claim it', events: [] };
  }

  prize.status = 'claimed';
  prize.inviteToken = '';
  prize.claimedByActorId = actorId;
  prize.claimedByName = seat.displayName || 'Winner';
  prize.updatedAtSeq = state.actionSeq;

  pushLog(
    state,
    findSeatIndex(state, seat) >= 0 ? findSeatIndex(state, seat) : null,
    prize.claimedByName,
    'claim_prize',
    prize.tokenLimit,
    prize.label,
  );
  return {
    ok: true,
    events: [
      {
        kind: 'prize_claimed',
        payload: {
          prizeId: prize.prizeId,
          shareId: prize.shareId,
          claimedByName: prize.claimedByName,
          label: prize.label,
          tokenLimit: prize.tokenLimit,
        },
      },
    ],
  };
}

export function revokePrize(
  state: PokerTableState,
  seat: RoomSeatRef,
  input: { shareId: string; phase?: RevokePrizePhase },
): EngineMutationOutcome {
  const shareId = typeof input.shareId === 'string' ? input.shareId.trim() : '';
  const phase = input.phase;
  const prize = state.prizes.find((p) => p.shareId === shareId);
  if (!prize) {
    return { ok: false, error: `Prize "${shareId}" not found`, events: [] };
  }
  const actorId = seat.actorId || seat.seatId;
  if (prize.sponsorActorId !== actorId) {
    return { ok: false, error: 'Only the original sponsor can revoke this prize', events: [] };
  }

  // Two-phase revoke:
  // 1) phase='begin' (lobby/showdown only): reserves prize as 'revoking' so a concurrent start_hand+fold
  //    cannot unlock it while modelShare.revokeShare RPC is in flight.
  // 2) phase='abort' (any phase): rolls a 'revoking' prize back to 'pledged' if revokeShare RPC failed.
  // 3) phase='commit' (any phase for 'revoking', or lobby/showdown single-shot when phase omitted):
  //    finalizes status='revoked' and wipes inviteToken.
  if (phase === 'begin') {
    if (prize.status === 'revoking') {
      return { ok: true, events: [] };
    }
    if (isHandActive(state.phase)) {
      return { ok: false, error: 'Cannot revoke a pledged prize while a hand is in progress', events: [] };
    }
    if (prize.status !== 'pledged') {
      return { ok: false, error: 'Only un-awarded pledged prizes can be revoked', events: [] };
    }
    prize.status = 'revoking';
    prize.updatedAtSeq = state.actionSeq;
    return { ok: true, events: [] };
  }

  if (phase === 'abort') {
    if (prize.status === 'pledged') {
      return { ok: true, events: [] };
    }
    if (prize.status !== 'revoking') {
      return { ok: false, error: 'Only a revoking prize can be aborted', events: [] };
    }
    prize.status = 'pledged';
    prize.updatedAtSeq = state.actionSeq;
    return { ok: true, events: [] };
  }

  if (prize.status === 'revoked') {
    return { ok: true, events: [] };
  }
  if (phase === 'commit') {
    if (prize.status !== 'revoking') {
      return { ok: false, error: 'Only a reserved revoking prize can be committed', events: [] };
    }
  } else {
    // Single-shot revoke_prize without phase: strictly requires no active hand unless already reserved.
    if (prize.status === 'pledged') {
      if (isHandActive(state.phase)) {
        return { ok: false, error: 'Cannot revoke a pledged prize while a hand is in progress', events: [] };
      }
    } else if (prize.status !== 'revoking') {
      return { ok: false, error: 'Only un-awarded pledged prizes can be revoked', events: [] };
    }
  }

  prize.status = 'revoked';
  prize.inviteToken = '';
  prize.updatedAtSeq = state.actionSeq;

  pushLog(
    state,
    findSeatIndex(state, seat) >= 0 ? findSeatIndex(state, seat) : null,
    prize.sponsorName,
    'revoke_prize',
    prize.tokenLimit,
    prize.label,
  );
  return {
    ok: true,
    events: [
      {
        kind: 'prize_revoked',
        payload: {
          prizeId: prize.prizeId,
          shareId: prize.shareId,
          sponsorName: prize.sponsorName,
          label: prize.label,
          tokenLimit: prize.tokenLimit,
        },
      },
    ],
  };
}

function unlockPledgedPrizes(
  state: PokerTableState,
  winnerSeatIndices: number[],
  events: Array<{ kind: string; payload: Record<string, unknown> }>,
): void {
  const pledged = state.prizes.filter((p) => p.status === 'pledged');
  if (pledged.length === 0) return;

  // Order winning seats clockwise from left of the dealer button (consistent with odd-chip allocation).
  const maxSeats = state.config.maxSeats;
  const uniqueWinnerIdx = Array.from(new Set(winnerSeatIndices)).sort((a, b) => {
    const da = (a - state.dealerSeatIdx - 1 + maxSeats * 2) % maxSeats;
    const db = (b - state.dealerSeatIdx - 1 + maxSeats * 2) % maxSeats;
    return da - db;
  });

  const realWinnerSeats = uniqueWinnerIdx
    .map((idx) => state.seats[idx])
    .filter((s): s is SeatState => s !== null && !s.isBot);

  const unlockedPrizes: TokenPrizeRecord[] = [];
  const rolledOverPrizes: TokenPrizeRecord[] = [];
  const assignedWinnersMap = new Map<number, SeatState>();
  let rrCursor = 0;

  for (const prize of pledged) {
    // Maka model_share.rs rejects redeeming a share issued by the same Host, so exclude only the
    // original sponsorActorId (and built-in bots already excluded above). Humans and AI Agents share equally.
    const eligible = realWinnerSeats.filter((w) => (w.actorId || w.seatId) !== prize.sponsorActorId);

    if (eligible.length === 0) {
      // Only the original sponsor (or built-in bots) won: keep status='pledged' so it rolls over cleanly
      // into the next hand (and the sponsor can still revoke it between hands).
      rolledOverPrizes.push(prize);
      continue;
    }

    const recipient = eligible[rrCursor % eligible.length]!;
    rrCursor++;
    prize.status = 'unlocked';
    prize.handNumber = state.handNumber;
    prize.winnerSeatIndices = eligible.map((s) => s.seatIdx);
    prize.winnerNames = eligible.map((s) => s.displayName);
    prize.assignedWinnerActorId = recipient.actorId || recipient.seatId;
    prize.assignedWinnerName = recipient.displayName;
    prize.updatedAtSeq = state.actionSeq;
    unlockedPrizes.push(prize);
    assignedWinnersMap.set(recipient.seatIdx, recipient);
  }

  if (unlockedPrizes.length > 0) {
    const totalTokens = unlockedPrizes.reduce((sum, p) => sum + p.tokenLimit, 0);
    const winners = Array.from(assignedWinnersMap.values());
    events.push({
      kind: 'prize_unlocked',
      payload: {
        handNumber: state.handNumber,
        prizeCount: unlockedPrizes.length,
        totalTokens,
        winners: winners.map((w) => ({ seatIdx: w.seatIdx, displayName: w.displayName, actorId: w.actorId })),
      },
    });
  }

  if (rolledOverPrizes.length > 0) {
    const totalTokens = rolledOverPrizes.reduce((sum, p) => sum + p.tokenLimit, 0);
    const reason = realWinnerSeats.length === 0 ? 'bot_won' : 'sponsor_won';
    events.push({
      kind: 'prize_rollover',
      payload: {
        handNumber: state.handNumber,
        prizeCount: rolledOverPrizes.length,
        totalTokens,
        reason,
      },
    });
  }
}

export function startHand(state: PokerTableState, seat: RoomSeatRef): EngineMutationOutcome {
  if (isHandActive(state.phase)) {
    return { ok: false, error: 'A hand is already in progress', events: [] };
  }

  recordRoomSeat(state, seat.seatId);
  // Auto-rebuy busted built-in bots so bot tables stay lively.
  for (const s of state.seats) {
    if (s && s.isBot && s.stack === 0) {
      s.stack = state.config.startingStack;
      s.allIn = false;
    }
  }

  const fundedSeats = state.seats.filter((s): s is SeatState => Boolean(s && s.connected && s.stack > 0));
  if (fundedSeats.length < 2) {
    return { ok: false, error: 'At least 2 connected seated players with chips are required', events: [] };
  }

  // Prune old claimed/revoked prizes from prior hands; keep pledged, revoking, & unclaimed unlocked prizes intact.
  state.prizes = state.prizes.filter(
    (p) => p.status === 'pledged' || p.status === 'revoking' || p.status === 'unlocked',
  );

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
    s.speechBubble = null;
    if (s.connected && s.stack > 0) {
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
  unlockPledgedPrizes(state, [winner.seatIdx], events);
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
  unlockPledgedPrizes(
    state,
    winners.map((w) => w.seatIdx),
    events,
  );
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
  say?: string;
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
  const cleanSay = typeof options.say === 'string' ? options.say.replace(/\s+/g, ' ').trim().slice(0, 48) : '';
  const applySay = () => {
    if (cleanSay) {
      player.speechBubble = { text: cleanSay, atSeq: state.actionSeq };
    }
  };

  if (action === 'fold') {
    player.folded = true;
    player.hasActedThisStreet = true;
    player.actedSinceFullRaise = true;
    player.lastAction = 'Fold';
    state.actionSeq++;
    applySay();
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
    applySay();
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
    applySay();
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
    applySay();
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
  applySay();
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
      isBot: s.isBot,
      botStyle: s.botStyle,
      speechBubble: s.speechBubble ? { ...s.speechBubble } : null,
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

  const fundedCount = state.seats.filter((s) => s !== null && s.connected && (s.stack > 0 || s.isBot)).length;
  const openSeats = state.seats
    .map((s, i) => (s === null ? i : -1))
    .filter((i) => i >= 0);
  const replaceableSeats = !isHandActive(state.phase)
    ? state.seats
        .map((s, i) => (s === null || s.isBot ? i : -1))
        .filter((i) => i >= 0)
    : openSeats;

  if (!me) {
    if (replaceableSeats.length > 0) {
      const actorKey = seat.actorId || seat.seatId;
      const sitStack = Object.hasOwn(state.departedStacks, actorKey)
        ? state.departedStacks[actorKey]
        : state.config.startingStack;
      legalActions.push({
        action: 'sit_down',
        description: 'Take an open seat (or replace an idle bot) at the poker table.',
        constraints: { openSeats: replaceableSeats, startingStack: sitStack },
      });
    }
    if (!isHandActive(state.phase) && fundedCount >= 2) {
      legalActions.push({
        action: 'start_hand',
        description: "Deal the next hand of No-Limit Texas Hold'em.",
        constraints: { fundedPlayers: fundedCount },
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
    legalActions.push({
      action: 'table_talk',
      description: 'Show a short speech bubble above your clay avatar.',
    });
  }

  // Built-in bot controls (open to any room member for effortless table filling).
  if (openSeats.length > 0) {
    legalActions.push({
      action: 'add_bot',
      description: 'Seat a built-in AI clay strategy bot at an open seat.',
      constraints: { openSeats },
    });
  }
  const botSeats = state.seats.filter((s): s is SeatState => Boolean(s && s.isBot)).map((s) => s.seatIdx);
  if (!isHandActive(state.phase) && botSeats.length > 0) {
    legalActions.push({
      action: 'remove_bot',
      description: 'Remove a built-in bot from its seat between hands.',
      constraints: { botSeats },
    });
  }
  if (isHandActive(state.phase) && state.actingSeatIdx !== null && state.seats[state.actingSeatIdx]?.isBot) {
    legalActions.push({
      action: 'step_bot',
      description: 'Advance the currently acting built-in strategy bot.',
      constraints: { actingSeatIdx: state.actingSeatIdx },
    });
  }

  // Strict per-seat Token Prize Pool projection:
  // 1) Whenever a hand is active (preflop/flop/turn/river), inviteToken is NEVER projected to ANY seat
  //    (including prior-hand unclaimed prizes).
  // 2) Only between hands (waiting/showdown), an unlocked prize reveals inviteToken exclusively to its assigned winner.
  const handActive = isHandActive(state.phase);
  const viewerActorId = seat.actorId || seat.seatId;
  let pendingClaimCount = 0;
  let pendingClaimTokens = 0;

  const visiblePrizes: PublicTokenPrizeView[] = state.prizes
    .filter((p) => p.status !== 'revoked' && p.status !== 'revoking')
    .map((p) => {
      const isMySponsor = p.sponsorActorId === viewerActorId;
      const canEscalate = p.status === 'pledged' && isMySponsor;
      const canRevoke = p.status === 'pledged' && isMySponsor && !handActive;
      const isMyUnlocked =
        p.status === 'unlocked' &&
        p.assignedWinnerActorId === viewerActorId &&
        p.inviteToken.length > 0;
      const canClaim = !handActive && isMyUnlocked;
      if (handActive && isMyUnlocked) {
        pendingClaimCount++;
        pendingClaimTokens += p.tokenLimit;
      }
      const projected: PublicTokenPrizeView = {
        prizeId: p.prizeId,
        shareId: p.shareId,
        sponsorActorId: p.sponsorActorId,
        sponsorName: p.sponsorName,
        label: p.label,
        models: p.models.map((m) => ({ ...m })),
        tokenLimit: p.tokenLimit,
        status: p.status,
        isMySponsor,
        canEscalate,
        canRevoke,
        canClaim,
        winnerSeatIndices: [...p.winnerSeatIndices],
        winnerNames: [...p.winnerNames],
        assignedWinnerActorId: p.assignedWinnerActorId,
        assignedWinnerName: p.assignedWinnerName,
        claimedByName: p.claimedByName,
      };
      if (canClaim) {
        projected.inviteToken = p.inviteToken;
      }
      return projected;
    });

  const claimablePrizes = visiblePrizes.filter((p) => p.canClaim);
  const pledgedPrizes = visiblePrizes.filter((p) => p.status === 'pledged');
  const prizePool: TokenPrizePoolView = {
    totalPledgedTokens: pledgedPrizes.reduce((sum, p) => sum + p.tokenLimit, 0),
    totalClaimableTokens: claimablePrizes.reduce((sum, p) => sum + p.tokenLimit, 0),
    pendingClaimCount,
    pendingClaimTokens,
    pledgedCount: pledgedPrizes.length,
    prizes: visiblePrizes,
    claimablePrizes,
  };

  legalActions.push({
    action: 'pledge_prize',
    description: 'Pledge a Maka shared model Token invite into the live prize pool.',
  });
  // Include sponsor/winner prizes across phase transitions in legalActions so completed external
  // Model Share RPCs (updateShareLimit / revokeShare / acceptInvite) always converge cleanly on the table.
  const myEscalatable = state.prizes
    .filter((p) => p.sponsorActorId === viewerActorId && (p.status === 'pledged' || p.status === 'unlocked'))
    .map((p) => p.shareId);
  if (myEscalatable.length > 0) {
    legalActions.push({
      action: 'escalate_prize',
      description: 'Increase or reconcile the Token budget of your sponsored prize.',
      constraints: { shareIds: myEscalatable },
    });
  }
  const myRevocable = state.prizes
    .filter(
      (p) =>
        p.sponsorActorId === viewerActorId &&
        ((p.status === 'pledged' && !handActive) || p.status === 'revoking' || p.status === 'revoked'),
    )
    .map((p) => p.shareId);
  if (myRevocable.length > 0) {
    legalActions.push({
      action: 'revoke_prize',
      description: 'Remove your revoked un-awarded Token prize from the pot.',
      constraints: { shareIds: myRevocable },
    });
  }
  const myReconcilableClaims = state.prizes
    .filter(
      (p) =>
        p.assignedWinnerActorId === viewerActorId &&
        (p.status === 'unlocked' || (p.status === 'claimed' && p.claimedByActorId === viewerActorId)),
    )
    .map((p) => p.shareId);
  if (myReconcilableClaims.length > 0) {
    legalActions.push({
      action: 'claim_prize',
      description: 'Mark a won Token prize as claimed after redeeming its inviteToken.',
      constraints: { shareIds: myReconcilableClaims },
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
      prizePool,
    },
    legalActions,
    turn,
  };
}
