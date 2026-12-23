import { decodeChipDragDatagram, encodeChipDragDatagram } from './engine/datagram.ts';
import {
  addBot,
  applyBettingAction,
  claimPrize,
  createInitialTableState,
  escalatePrize,
  findSeatIndex,
  getTurnToken,
  handleJoin,
  handleLeave,
  pledgePrize,
  projectForSeat,
  rebuy,
  removeBot,
  revokePrize,
  sitDown,
  standUp,
  startHand,
  stepBot,
  tableTalk,
  type BotStyle,
  type EngineMutationOutcome,
  type PokerSeatView,
  type PokerTableState,
  type RoomSeatRef,
  type SeatProjection,
  type TableConfig,
  type TokenPrizeModelRef,
} from './engine/table.ts';

export interface SpaceEvent {
  kind: string;
  payload?: unknown;
  audience?: 'all' | readonly string[];
}

export interface SpaceDatagramPacket {
  recipients: 'all' | string[];
  bytes: Uint8Array;
}

export interface SpaceActionOutcome {
  ok?: boolean;
  result?: unknown;
  error?: string;
  events?: SpaceEvent[];
  wake?: string[];
}

export interface SpaceActionContext {
  roomId: string;
  spaceId: string;
  now(): number;
  emit(kind: string, payload?: unknown, audience?: 'all' | readonly string[]): void;
  sendDatagram(recipients: 'all' | readonly string[], bytes: Uint8Array): void;
}

export interface SpaceActionHandler<State, Input = Record<string, unknown>> {
  description: string;
  schema: Record<string, unknown>;
  handle(
    state: State,
    seat: RoomSeatRef,
    input: Input,
    ctx: SpaceActionContext,
  ): SpaceActionOutcome | void;
}

export interface SpaceDefinition<State = unknown, Config = Record<string, unknown>, View = unknown> {
  id?: string;
  uiRuntime?: 'nsh' | 'webview';
  uiEntry?: string;
  initialState(config: Config): State;
  projectForSeat(state: State, seat: RoomSeatRef): SeatProjection;
  actions: Record<string, SpaceActionHandler<State, Record<string, unknown>>>;
  onJoin?(state: State, seat: RoomSeatRef, ctx: SpaceActionContext): SpaceActionOutcome | void;
  onLeave?(state: State, seat: RoomSeatRef, ctx: SpaceActionContext): SpaceActionOutcome | void;
  onDatagram?(state: State, seat: RoomSeatRef, bytes: Uint8Array, ctx: SpaceActionContext): void;
  agent?: {
    wakeupOn?: string[];
  };
}

export type SpaceActionErrorCode =
  | 'seat_not_found'
  | 'unknown_action'
  | 'stale_turn'
  | 'illegal_action'
  | 'invalid_params'
  | 'rejected';

export interface SpaceHostRuntimeOptions<Config = Record<string, unknown>> {
  roomId: string;
  spaceId: string;
  config?: Config;
  now?: () => number;
}

export interface SpaceActRequest {
  requestId?: string;
  action: string;
  params?: unknown;
  turn?: string;
}

export interface SpaceSnapshotEnvelope<View = unknown> {
  type: 'snapshot';
  spaceId: string;
  seat: RoomSeatRef;
  members: RoomSeatRef[];
  view: View;
  legalActions: SeatProjection['legalActions'];
  turn: string;
}

export interface SpaceActionResultEnvelope {
  type: 'action_result';
  requestId?: string;
  ok: boolean;
  result?: unknown;
  error?: string;
  code?: SpaceActionErrorCode;
  currentTurn?: string;
}

export interface SpaceDispatchEnvelope<View = unknown> {
  snapshots: Map<string, SpaceSnapshotEnvelope<View>>;
  events: Map<string, Array<{ type: 'event'; kind: string; payload?: unknown }>>;
  datagrams: SpaceDatagramPacket[];
  wake: string[];
}

export interface SpaceActDispatchResult<View = unknown> extends SpaceDispatchEnvelope<View> {
  reply: SpaceActionResultEnvelope;
}

export interface DefinedSpace<State = unknown, Config = Record<string, unknown>, View = unknown> {
  readonly __makaSpace: true;
  readonly definition: SpaceDefinition<State, Config, View>;
  createRuntime(options: SpaceHostRuntimeOptions<Config>): SpaceHostRuntime<State, Config, View>;
  __makaHostCall(op: string, payload?: unknown): unknown;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneBoundary<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function validateAgainstSchema(
  value: unknown,
  schema: Record<string, unknown>,
  path: string,
): string | null {
  if (!isPlainRecord(schema)) return null;

  if (Array.isArray(schema.enum) && !schema.enum.some((c) => Object.is(c, value))) {
    return `${path} must be one of the allowed values`;
  }
  if (Object.hasOwn(schema, 'const') && !Object.is(schema.const, value)) {
    return `${path} does not match expected constant`;
  }

  const expectedTypes = Array.isArray(schema.type)
    ? schema.type.filter((item): item is string => typeof item === 'string')
    : typeof schema.type === 'string'
      ? [schema.type]
      : [];

  if (expectedTypes.length > 0) {
    const matchesType = expectedTypes.some((type) => {
      switch (type) {
        case 'null':
          return value === null;
        case 'boolean':
          return typeof value === 'boolean';
        case 'string':
          return typeof value === 'string';
        case 'number':
          return typeof value === 'number' && Number.isFinite(value);
        case 'integer':
          return typeof value === 'number' && Number.isInteger(value);
        case 'array':
          return Array.isArray(value);
        case 'object':
          return isPlainRecord(value);
        default:
          return true;
      }
    });
    if (!matchesType) {
      return `${path} must be of type ${expectedTypes.join(' | ')}`;
    }
  }

  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      return `${path} must be >= ${schema.minimum}`;
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      return `${path} must be <= ${schema.maximum}`;
    }
  }

  if (isPlainRecord(value)) {
    const props = isPlainRecord(schema.properties) ? schema.properties : undefined;
    if (Array.isArray(schema.required)) {
      for (const req of schema.required) {
        if (typeof req === 'string' && (!Object.hasOwn(value, req) || value[req] === undefined)) {
          return `${path}.${req} is required`;
        }
      }
    }
    if (schema.additionalProperties === false && props) {
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(props, key)) {
          return `${path}.${key} is not allowed`;
        }
      }
    }
    if (props) {
      for (const [key, propSchema] of Object.entries(props)) {
        if (Object.hasOwn(value, key) && value[key] !== undefined && isPlainRecord(propSchema)) {
          const err = validateAgainstSchema(value[key], propSchema, `${path}.${key}`);
          if (err) return err;
        }
      }
    }
  }
  return null;
}

// Mirrors @maka/plugin-sdk/src/space.ts SpaceHostRuntime so the plugin bundle is self-contained
// and wire-compatible with Maka's Space host loader (__makaSpace / createRuntime / __makaHostCall).
export class SpaceHostRuntime<State = unknown, Config = Record<string, unknown>, View = unknown> {
  readonly roomId: string;
  readonly spaceId: string;
  private readonly def: SpaceDefinition<State, Config, View>;
  private readonly state: State;
  private readonly nowFn: () => number;
  private readonly seats = new Map<string, RoomSeatRef>();
  private readonly lastSnapshotDigest = new Map<string, string>();
  private readonly lastTurnBySeat = new Map<string, string>();

  constructor(
    definition: SpaceDefinition<State, Config, View>,
    options: SpaceHostRuntimeOptions<Config>,
  ) {
    this.def = definition;
    this.roomId = options.roomId;
    this.spaceId = options.spaceId;
    this.nowFn = options.now ?? (() => Date.now());
    this.state = definition.initialState((options.config ?? {}) as Config);
  }

  listSeats(): RoomSeatRef[] {
    return Array.from(this.seats.values(), (seat) => ({ ...seat, isSelf: false }));
  }

  private createContext(): {
    ctx: SpaceActionContext;
    events: SpaceEvent[];
    datagrams: SpaceDatagramPacket[];
  } {
    const events: SpaceEvent[] = [];
    const datagrams: SpaceDatagramPacket[] = [];
    const ctx: SpaceActionContext = {
      roomId: this.roomId,
      spaceId: this.spaceId,
      now: () => this.nowFn(),
      emit: (kind, payload, audience = 'all') => {
        events.push({ kind, payload: cloneBoundary(payload), audience });
      },
      sendDatagram: (recipients, bytes) => {
        datagrams.push({
          recipients: recipients === 'all' ? 'all' : [...recipients],
          bytes: new Uint8Array(bytes),
        });
      },
    };
    return { ctx, events, datagrams };
  }

  private buildSnapshot(seat: RoomSeatRef): SpaceSnapshotEnvelope<View> {
    const selfSeat: RoomSeatRef = { ...seat, isSelf: true };
    const rawProjection = this.def.projectForSeat(this.state, selfSeat);
    const view = cloneBoundary(rawProjection.view) as unknown as View;
    const legalActions = cloneBoundary(
      Array.isArray(rawProjection.legalActions) ? rawProjection.legalActions : [],
    );
    const turn = String(rawProjection.turn ?? '');
    const members = Array.from(this.seats.values(), (entry) => ({
      ...entry,
      isSelf: entry.seatId === seat.seatId,
    }));
    this.lastTurnBySeat.set(seat.seatId, turn);
    return {
      type: 'snapshot',
      spaceId: this.spaceId,
      seat: selfSeat,
      members,
      view,
      legalActions,
      turn,
    };
  }

  private collectDeltas(
    forceSeatIds: ReadonlySet<string>,
    emitted: SpaceEvent[],
    datagrams: SpaceDatagramPacket[],
    explicitWake: readonly string[] = [],
  ): SpaceDispatchEnvelope<View> {
    const snapshots = new Map<string, SpaceSnapshotEnvelope<View>>();
    for (const seat of this.seats.values()) {
      const snap = this.buildSnapshot(seat);
      const digest = JSON.stringify(snap);
      if (forceSeatIds.has(seat.seatId) || this.lastSnapshotDigest.get(seat.seatId) !== digest) {
        this.lastSnapshotDigest.set(seat.seatId, digest);
        snapshots.set(seat.seatId, snap);
      }
    }

    const events = new Map<string, Array<{ type: 'event'; kind: string; payload?: unknown }>>();
    const wakeupKinds = new Set(this.def.agent?.wakeupOn ?? []);
    const wakeSet = new Set<string>(explicitWake);

    for (const ev of emitted) {
      const targets =
        ev.audience === undefined || ev.audience === 'all'
          ? Array.from(this.seats.keys())
          : ev.audience.filter((id) => this.seats.has(id));
      for (const seatId of targets) {
        let queue = events.get(seatId);
        if (!queue) {
          queue = [];
          events.set(seatId, queue);
        }
        queue.push({ type: 'event', kind: ev.kind, payload: ev.payload });
        const targetSeat = this.seats.get(seatId);
        if (targetSeat?.kind === 'agent' && wakeupKinds.has(ev.kind)) {
          wakeSet.add(seatId);
        }
      }
    }

    return { snapshots, events, datagrams, wake: Array.from(wakeSet) };
  }

  observe(seatId: string): SpaceSnapshotEnvelope<View> | null {
    const seat = this.seats.get(seatId);
    if (!seat) return null;
    const snap = this.buildSnapshot(seat);
    this.lastSnapshotDigest.set(seatId, JSON.stringify(snap));
    return snap;
  }

  join(seat: RoomSeatRef): SpaceDispatchEnvelope<View> {
    const stored: RoomSeatRef = {
      seatId: seat.seatId,
      actorId: seat.actorId,
      memberId: seat.memberId,
      displayName: seat.displayName,
      kind: seat.kind,
    };
    const isNew = !this.seats.has(stored.seatId);
    this.seats.set(stored.seatId, stored);

    const { ctx, events, datagrams } = this.createContext();
    let wake: string[] = [];
    if (isNew && this.def.onJoin) {
      const outcome = this.def.onJoin(this.state, { ...stored, isSelf: true }, ctx);
      if (outcome?.events) {
        for (const ev of outcome.events) {
          events.push({ kind: ev.kind, payload: cloneBoundary(ev.payload), audience: ev.audience });
        }
      }
      if (outcome?.wake) wake = [...outcome.wake];
    }
    return this.collectDeltas(new Set([stored.seatId]), events, datagrams, wake);
  }

  leave(seatId: string): SpaceDispatchEnvelope<View> {
    const seat = this.seats.get(seatId);
    if (!seat) {
      return { snapshots: new Map(), events: new Map(), datagrams: [], wake: [] };
    }
    this.seats.delete(seatId);
    this.lastSnapshotDigest.delete(seatId);
    this.lastTurnBySeat.delete(seatId);

    const { ctx, events, datagrams } = this.createContext();
    let wake: string[] = [];
    if (this.def.onLeave) {
      const outcome = this.def.onLeave(this.state, { ...seat, isSelf: true }, ctx);
      if (outcome?.events) {
        for (const ev of outcome.events) {
          events.push({ kind: ev.kind, payload: cloneBoundary(ev.payload), audience: ev.audience });
        }
      }
      if (outcome?.wake) wake = [...outcome.wake];
    }
    return this.collectDeltas(new Set(), events, datagrams, wake);
  }

  act(seatId: string, request: SpaceActRequest): SpaceActDispatchResult<View> {
    const empty = (reply: SpaceActionResultEnvelope): SpaceActDispatchResult<View> => ({
      reply,
      snapshots: new Map(),
      events: new Map(),
      datagrams: [],
      wake: [],
    });

    const seat = this.seats.get(seatId);
    if (!seat) {
      return empty({
        type: 'action_result',
        requestId: request.requestId,
        ok: false,
        code: 'seat_not_found',
        error: `Seat "${seatId}" is not seated in space "${this.spaceId}"`,
      });
    }

    const actionName = request.action;
    if (!actionName || !Object.hasOwn(this.def.actions, actionName)) {
      return empty({
        type: 'action_result',
        requestId: request.requestId,
        ok: false,
        code: 'unknown_action',
        error: `Unknown action "${actionName}"`,
      });
    }

    const currentProjection = this.buildSnapshot(seat);
    const currentTurn = currentProjection.turn;
    // Out-of-band prize pool & table-talk actions reconcile idempotently by shareId and must never
    // fail with stale_turn due to concurrent betting progression (prevents Model Share <-> table drift).
    const TURN_FREE_ACTIONS = new Set([
      'pledge_prize',
      'escalate_prize',
      'revoke_prize',
      'claim_prize',
      'table_talk',
    ]);
    if (
      !TURN_FREE_ACTIONS.has(actionName) &&
      request.turn !== undefined &&
      request.turn !== '' &&
      request.turn !== currentTurn
    ) {
      return empty({
        type: 'action_result',
        requestId: request.requestId,
        ok: false,
        code: 'stale_turn',
        error: `Stale turn "${request.turn}"; current turn is "${currentTurn}"`,
        currentTurn,
      });
    }

    if (!currentProjection.legalActions.some((entry) => entry.action === actionName)) {
      return empty({
        type: 'action_result',
        requestId: request.requestId,
        ok: false,
        code: 'illegal_action',
        error: `Action "${actionName}" is not legal in turn "${currentTurn}"`,
        currentTurn,
      });
    }

    const handler = this.def.actions[actionName];
    const params = request.params === undefined ? {} : request.params;
    const validationError = validateAgainstSchema(params, handler.schema, 'params');
    if (validationError) {
      return empty({
        type: 'action_result',
        requestId: request.requestId,
        ok: false,
        code: 'invalid_params',
        error: validationError,
        currentTurn,
      });
    }

    const { ctx, events, datagrams } = this.createContext();
    let outcome: SpaceActionOutcome | void;
    try {
      outcome = handler.handle(
        this.state,
        { ...seat, isSelf: true },
        cloneBoundary(params) as Record<string, unknown>,
        ctx,
      );
    } catch (error) {
      return empty({
        type: 'action_result',
        requestId: request.requestId,
        ok: false,
        code: 'rejected',
        error: error instanceof Error ? error.message : String(error),
        currentTurn,
      });
    }

    if (outcome?.ok === false) {
      return empty({
        type: 'action_result',
        requestId: request.requestId,
        ok: false,
        code: 'rejected',
        error: outcome.error ?? 'Action rejected',
        currentTurn,
      });
    }

    if (outcome?.events) {
      for (const ev of outcome.events) {
        events.push({ kind: ev.kind, payload: cloneBoundary(ev.payload), audience: ev.audience });
      }
    }

    const deltas = this.collectDeltas(new Set(), events, datagrams, outcome?.wake ?? []);
    return {
      ...deltas,
      reply: {
        type: 'action_result',
        requestId: request.requestId,
        ok: true,
        result: outcome?.result !== undefined ? cloneBoundary(outcome.result) : undefined,
        currentTurn: this.lastTurnBySeat.get(seatId) ?? currentTurn,
      },
    };
  }

  datagram(seatId: string, bytes: Uint8Array): SpaceDatagramPacket[] {
    const seat = this.seats.get(seatId);
    if (!seat) return [];
    if (!this.def.onDatagram) {
      const others = Array.from(this.seats.keys()).filter((id) => id !== seatId);
      return others.length > 0 ? [{ recipients: others, bytes: new Uint8Array(bytes) }] : [];
    }
    const { ctx, datagrams } = this.createContext();
    this.def.onDatagram(this.state, { ...seat, isSelf: true }, new Uint8Array(bytes), ctx);
    return datagrams;
  }
}

export function defineSpace<State = unknown, Config = Record<string, unknown>, View = unknown>(
  definition: SpaceDefinition<State, Config, View>,
): DefinedSpace<State, Config, View> {
  if (typeof definition.initialState !== 'function') {
    throw new TypeError('defineSpace requires an initialState(config) function');
  }
  if (typeof definition.projectForSeat !== 'function') {
    throw new TypeError('defineSpace requires a projectForSeat(state, seat) function');
  }
  if (!isPlainRecord(definition.actions)) {
    throw new TypeError('defineSpace requires an actions map');
  }
  for (const [name, handler] of Object.entries(definition.actions)) {
    if (!handler || typeof handler.handle !== 'function') {
      throw new TypeError(`Action "${name}" must declare a handle(state, seat, input, ctx) function`);
    }
  }

  let hostRuntime: SpaceHostRuntime<State, Config, View> | null = null;
  const serializeEnvelope = (envelope: SpaceDispatchEnvelope<View>) => ({
    snapshots: Object.fromEntries(envelope.snapshots),
    events: Object.fromEntries(envelope.events),
    datagrams: envelope.datagrams.map((packet) => ({
      recipients: packet.recipients,
      bytes: Array.from(packet.bytes),
    })),
    wake: envelope.wake,
  });

  return Object.freeze({
    __makaSpace: true as const,
    definition,
    createRuntime(options: SpaceHostRuntimeOptions<Config>) {
      return new SpaceHostRuntime(definition, options);
    },
    __makaHostCall(op: string, payload?: unknown): unknown {
      const arg = isPlainRecord(payload) ? payload : {};
      if (op === 'init') {
        hostRuntime = new SpaceHostRuntime(definition, {
          roomId: String(arg.roomId ?? ''),
          spaceId: String(arg.spaceId ?? definition.id ?? ''),
          config: (arg.config ?? {}) as Config,
        });
        return {
          ok: true,
          hasDatagram: typeof definition.onDatagram === 'function',
          wakeupOn: definition.agent?.wakeupOn ?? [],
        };
      }
      if (!hostRuntime) {
        throw new Error('Space runtime has not been initialized');
      }
      if (op === 'join') {
        return serializeEnvelope(hostRuntime.join(arg.seat as RoomSeatRef));
      }
      if (op === 'leave') {
        return serializeEnvelope(hostRuntime.leave(String(arg.seatId ?? '')));
      }
      if (op === 'observe') {
        return hostRuntime.observe(String(arg.seatId ?? ''));
      }
      if (op === 'act') {
        const res = hostRuntime.act(String(arg.seatId ?? ''), {
          requestId: typeof arg.requestId === 'string' ? arg.requestId : undefined,
          action: String(arg.action ?? ''),
          params: arg.params,
          turn: typeof arg.turn === 'string' ? arg.turn : undefined,
        });
        return {
          reply: res.reply,
          ...serializeEnvelope(res),
        };
      }
      if (op === 'datagram') {
        const raw = Array.isArray(arg.bytes) ? arg.bytes : [];
        const packets = hostRuntime.datagram(String(arg.seatId ?? ''), new Uint8Array(raw));
        return packets.map((packet) => ({
          recipients: packet.recipients,
          bytes: Array.from(packet.bytes),
        }));
      }
      throw new Error(`Unknown host op "${op}"`);
    },
  });
}

function resolveActingAgentWake(state: PokerTableState): string[] {
  if (state.phase === 'waiting' || state.phase === 'showdown' || state.actingSeatIdx === null) {
    return [];
  }
  const actor = state.seats[state.actingSeatIdx];
  if (!actor || actor.kind !== 'agent' || actor.isBot || !actor.connected) {
    return [];
  }
  return [actor.seatId];
}

function dispatchOutcome(
  outcome: EngineMutationOutcome,
  ctx?: SpaceActionContext,
  wake?: readonly string[],
): SpaceActionOutcome {
  if (outcome.ok && ctx?.emit) {
    for (const ev of outcome.events) {
      ctx.emit(ev.kind, ev.payload);
    }
  }
  const resolvedWake = outcome.ok && wake && wake.length > 0 ? [...wake] : undefined;
  return {
    ok: outcome.ok,
    ...(outcome.error ? { error: outcome.error } : {}),
    // Avoid double-emitting events when SpaceHostRuntime already captured them via ctx.emit.
    ...(ctx?.emit ? {} : { events: outcome.events }),
    ...(resolvedWake ? { wake: resolvedWake } : {}),
  };
}

function readTurn(input: Record<string, unknown> | undefined): string | undefined {
  return typeof input?.turn === 'string' ? input.turn : undefined;
}

function readSay(input: Record<string, unknown> | undefined): string | undefined {
  return typeof input?.say === 'string' ? input.say : undefined;
}

export const pokerDefinition: SpaceDefinition<PokerTableState, TableConfig, PokerSeatView> = {
  id: 'poker',
  uiRuntime: 'webview',
  uiEntry: 'web/index.html',

  initialState(config?: TableConfig): PokerTableState {
    return createInitialTableState(config);
  },

  projectForSeat(state: PokerTableState, seat: RoomSeatRef): SeatProjection {
    return projectForSeat(state, seat);
  },

  actions: {
    sit_down: {
      description: "Take an open seat at the No-Limit Texas Hold'em table with a starting stack.",
      schema: {
        type: 'object',
        properties: {
          seatIdx: {
            type: 'integer',
            minimum: 0,
            maximum: 7,
            description: 'Optional preferred seat index (0-7). Omit to take the first open seat.',
          },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const seatIdx = typeof input?.seatIdx === 'number' ? input.seatIdx : undefined;
        return dispatchOutcome(sitDown(state, seat, seatIdx), ctx);
      },
    },

    stand_up: {
      description: 'Leave your seat at the table. Automatically folds if you are in an active hand.',
      schema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      handle(state, seat, _input, ctx) {
        const prevActor = state.actingSeatIdx;
        const prevPhase = state.phase;
        const outcome = standUp(state, seat);
        const turnHandedOver = state.actingSeatIdx !== prevActor || state.phase !== prevPhase;
        return dispatchOutcome(outcome, ctx, turnHandedOver ? resolveActingAgentWake(state) : undefined);
      },
    },

    rebuy: {
      description: 'Replenish chips to the starting stack when your stack is 0 between hands.',
      schema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      handle(state, seat, _input, ctx) {
        return dispatchOutcome(rebuy(state, seat), ctx);
      },
    },

    start_hand: {
      description: 'Shuffle the deck, rotate the dealer button, post blinds, and deal the next hand.',
      schema: {
        type: 'object',
        properties: {
          turn: {
            type: 'string',
            description: 'Optional current turn token for optimistic concurrency control.',
          },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const expected = getTurnToken(state);
        const turn = readTurn(input);
        if (turn !== undefined && turn !== expected) {
          return { ok: false, error: `stale_turn: expected ${expected}, got ${turn}` };
        }
        const outcome = startHand(state, seat);
        return dispatchOutcome(outcome, ctx, resolveActingAgentWake(state));
      },
    },

    fold: {
      description: 'Fold your hand and forfeit any chips already committed to the pot.',
      schema: {
        type: 'object',
        properties: {
          turn: { type: 'string', description: 'Current turn token from the latest seat snapshot.' },
          say: { type: 'string', description: 'Optional short table-talk bubble (max 48 chars).' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const outcome = applyBettingAction(state, seat, 'fold', { turn: readTurn(input), say: readSay(input) });
        return dispatchOutcome(outcome, ctx, resolveActingAgentWake(state));
      },
    },

    check: {
      description: 'Check (pass action without adding chips) when facing no bet on the current street.',
      schema: {
        type: 'object',
        properties: {
          turn: { type: 'string', description: 'Current turn token from the latest seat snapshot.' },
          say: { type: 'string', description: 'Optional short table-talk bubble (max 48 chars).' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const outcome = applyBettingAction(state, seat, 'check', { turn: readTurn(input), say: readSay(input) });
        return dispatchOutcome(outcome, ctx, resolveActingAgentWake(state));
      },
    },

    call: {
      description: 'Call the current bet on this street (or go all-in if your stack is smaller than the bet).',
      schema: {
        type: 'object',
        properties: {
          turn: { type: 'string', description: 'Current turn token from the latest seat snapshot.' },
          say: { type: 'string', description: 'Optional short table-talk bubble (max 48 chars).' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const outcome = applyBettingAction(state, seat, 'call', { turn: readTurn(input), say: readSay(input) });
        return dispatchOutcome(outcome, ctx, resolveActingAgentWake(state));
      },
    },

    raise: {
      description:
        'Bet or raise to a target total street bet amount (inclusive of chips you already put in on this street). Check legalActions constraints for minRaise and maxRaise.',
      schema: {
        type: 'object',
        required: ['amount'],
        properties: {
          amount: {
            type: 'integer',
            minimum: 1,
            description: 'Target total bet on the current street ("raise to").',
          },
          turn: { type: 'string', description: 'Current turn token from the latest seat snapshot.' },
          say: { type: 'string', description: 'Optional short table-talk bubble (max 48 chars).' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const outcome = applyBettingAction(state, seat, 'raise', {
          amount: input?.amount as number,
          turn: readTurn(input),
          say: readSay(input),
        });
        return dispatchOutcome(outcome, ctx, resolveActingAgentWake(state));
      },
    },

    all_in: {
      description: 'Shove all remaining chips into the pot.',
      schema: {
        type: 'object',
        properties: {
          turn: { type: 'string', description: 'Current turn token from the latest seat snapshot.' },
          say: { type: 'string', description: 'Optional short table-talk bubble (max 48 chars).' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const outcome = applyBettingAction(state, seat, 'all_in', { turn: readTurn(input), say: readSay(input) });
        return dispatchOutcome(outcome, ctx, resolveActingAgentWake(state));
      },
    },

    table_talk: {
      description: 'Show a short speech bubble above your seated clay character (does not advance turn).',
      schema: {
        type: 'object',
        required: ['text'],
        properties: {
          text: { type: 'string', description: 'Short table talk or bluff taunt (max 48 chars).' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        return dispatchOutcome(tableTalk(state, seat, String(input?.text ?? '')), ctx);
      },
    },

    add_bot: {
      description: 'Seat a built-in strategy AI clay bot at an open seat.',
      schema: {
        type: 'object',
        properties: {
          seatIdx: { type: 'integer', minimum: 0, maximum: 7 },
          name: { type: 'string' },
          style: { type: 'string', enum: ['maniac', 'tight_shark', 'calling_station', 'tricky_pro'] },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        return dispatchOutcome(
          addBot(state, seat, {
            seatIdx: typeof input?.seatIdx === 'number' ? input.seatIdx : undefined,
            name: typeof input?.name === 'string' ? input.name : undefined,
            style: typeof input?.style === 'string' ? (input.style as BotStyle) : undefined,
          }),
          ctx,
        );
      },
    },

    remove_bot: {
      description: 'Remove a built-in strategy bot from its seat between hands.',
      schema: {
        type: 'object',
        required: ['seatIdx'],
        properties: {
          seatIdx: { type: 'integer', minimum: 0, maximum: 7 },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        return dispatchOutcome(removeBot(state, seat, input?.seatIdx as number), ctx);
      },
    },

    step_bot: {
      description: 'Advance the currently acting built-in strategy bot by one decision.',
      schema: {
        type: 'object',
        properties: {
          turn: { type: 'string' },
        },
        additionalProperties: false,
      },
      handle(state, _seat, input, ctx) {
        const outcome = stepBot(state, readTurn(input));
        return dispatchOutcome(outcome, ctx, resolveActingAgentWake(state));
      },
    },

    pledge_prize: {
      description:
        'Pledge a Maka Model Share invite into the live Token Prize Pool. inviteToken stays strictly hidden until hand settlement and is only revealed to the winning seat.',
      schema: {
        type: 'object',
        required: ['shareId', 'models', 'tokenLimit', 'inviteToken'],
        properties: {
          shareId: { type: 'string' },
          label: { type: 'string' },
          models: { type: 'array' },
          tokenLimit: { type: 'integer', minimum: 1 },
          inviteToken: { type: 'string' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        return dispatchOutcome(
          pledgePrize(state, seat, {
            shareId: String(input?.shareId ?? ''),
            label: typeof input?.label === 'string' ? input.label : undefined,
            models: Array.isArray(input?.models) ? (input.models as TokenPrizeModelRef[]) : [],
            tokenLimit: input?.tokenLimit as number,
            inviteToken: String(input?.inviteToken ?? ''),
          }),
          ctx,
        );
      },
    },

    escalate_prize: {
      description: 'Increase the Token budget of your already-pledged prize mid-hand (triggers golden token rain!).',
      schema: {
        type: 'object',
        required: ['shareId', 'newTokenLimit'],
        properties: {
          shareId: { type: 'string' },
          newTokenLimit: { type: 'integer', minimum: 1 },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        return dispatchOutcome(
          escalatePrize(state, seat, {
            shareId: String(input?.shareId ?? ''),
            newTokenLimit: input?.newTokenLimit as number,
          }),
          ctx,
        );
      },
    },

    claim_prize: {
      description: 'Mark a won Token prize as claimed after redeeming its inviteToken via SpaceBridge.modelShare.acceptInvite.',
      schema: {
        type: 'object',
        required: ['shareId'],
        properties: {
          shareId: { type: 'string' },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        return dispatchOutcome(claimPrize(state, seat, { shareId: String(input?.shareId ?? '') }), ctx);
      },
    },

    revoke_prize: {
      description:
        'Revoke your un-awarded pledged Token prize (supports two-phase begin/commit/abort so concurrent hands cannot unlock an in-flight revoke).',
      schema: {
        type: 'object',
        required: ['shareId'],
        properties: {
          shareId: { type: 'string' },
          phase: { type: 'string', enum: ['begin', 'commit', 'abort'] },
        },
        additionalProperties: false,
      },
      handle(state, seat, input, ctx) {
        const phase =
          input?.phase === 'begin' || input?.phase === 'commit' || input?.phase === 'abort'
            ? input.phase
            : undefined;
        return dispatchOutcome(
          revokePrize(state, seat, { shareId: String(input?.shareId ?? ''), ...(phase ? { phase } : {}) }),
          ctx,
        );
      },
    },
  },

  onJoin(state, seat, ctx) {
    return dispatchOutcome(handleJoin(state, seat), ctx);
  },

  onLeave(state, seat, ctx) {
    return dispatchOutcome(handleLeave(state, seat), ctx);
  },

  onDatagram(state, seat, bytes, ctx) {
    const frame = decodeChipDragDatagram(bytes);
    if (!frame) return;

    const myIdx = findSeatIndex(state, seat);
    if (myIdx < 0) return;

    const player = state.seats[myIdx]!;
    const sanitized = encodeChipDragDatagram({
      seatIdx: myIdx,
      x: frame.x,
      y: frame.y,
      amount: Math.min(frame.amount, player.stack),
      dragging: frame.dragging,
    });

    // Fan out to all other online room members (including spectators), using @maka/plugin-sdk's
    // ctx.sendDatagram(recipients: 'all' | readonly string[], bytes) signature.
    const recipients = state.roomSeatIds.filter((id) => id !== seat.seatId);
    if (recipients.length > 0) {
      ctx.sendDatagram(recipients, sanitized);
    } else if (state.roomSeatIds.length === 0) {
      const seatedOthers = state.seats
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.seatId !== seat.seatId && s.connected))
        .map((s) => s.seatId);
      if (seatedOthers.length > 0) {
        ctx.sendDatagram(seatedOthers, sanitized);
      }
    }
  },

  agent: {
    // Targeted turn wakeups are returned explicitly via outcome.wake = [actingSeat.seatId]
    // so only the single acting AI Agent is woken per turn instead of broadcasting to the whole table.
    wakeupOn: [],
  },
};

export const pokerSpace = defineSpace(pokerDefinition);

export default pokerSpace;
