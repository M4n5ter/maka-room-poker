import {
  Canvas,
  Text,
  View,
  cleanup,
  computed,
  effect,
  locale as nshLocale,
  mount,
  signal,
  type JSX,
} from 'nsh';
import {
  decodeChipDragDatagram,
  encodeChipDragDatagram,
  type ChipDragFrame,
} from './engine/datagram.ts';
import type {
  LegalActionDescriptor,
  PokerSeatView,
  PublicSeatView,
  RoomSeatRef,
} from './engine/table.ts';
import {
  formatErrorMessage,
  formatHandCategory,
  formatSeatAction,
  getMessages,
  normalizeLocale,
  type SupportedLocale,
} from './i18n.ts';
import {
  computeSeatAnchors,
  drawPokerTable,
  type Canvas2DLike,
  type CanvasSizeLike,
} from './ui/table-canvas.ts';

export interface SpaceSnapshotMessage {
  type: 'snapshot';
  spaceId: string;
  seat: RoomSeatRef;
  members?: RoomSeatRef[];
  view: PokerSeatView;
  legalActions: LegalActionDescriptor[];
  turn: string;
  locale?: string;
}

export interface SpaceActionResultMessage {
  type: 'action_result';
  requestId?: string;
  ok: boolean;
  error?: string;
}

export interface SpaceEventMessage {
  type: 'event';
  kind: string;
  payload?: Record<string, unknown>;
}

export interface SpaceHostLocaleMessage {
  type: 'host_context' | 'locale';
  locale?: string;
}

export type HostToPluginMessage =
  | SpaceSnapshotMessage
  | SpaceActionResultMessage
  | SpaceEventMessage
  | SpaceHostLocaleMessage;

export interface SpaceBridgeLike {
  readonly locale?: string;
  postMessage(message: Record<string, unknown>): void;
  onMessage(handler: (message: HostToPluginMessage) => void): (() => void) | void;
  postBinary?(bytes: Uint8Array): void;
  onBinary?(handler: (bytes: Uint8Array) => void): (() => void) | void;
}

interface LayoutBoundsEvent {
  bounds?: {
    origin: { x: number; y: number };
    size: { width: number; height: number };
  };
}

interface NshPointerLikeEvent {
  pagePosition?: { x: number; y: number };
  position?: { x: number; y: number };
  pageX?: number;
  pageY?: number;
  locationX?: number;
  locationY?: number;
}

declare global {
  var SpaceBridge: SpaceBridgeLike | undefined;
}

interface GhostDragEntry extends ChipDragFrame {
  updatedAt: number;
}

const GHOST_TTL_MS = 1600;
const DATAGRAM_MIN_INTERVAL_MS = 16;

const PALETTE = {
  bg: '#0a0e13',
  headerBg: 'rgba(13, 19, 25, 0.92)',
  panelBg: 'rgba(14, 20, 27, 0.95)',
  seatBg: 'rgba(16, 22, 30, 0.90)',
  seatSelfBg: 'rgba(20, 38, 33, 0.94)',
  seatEmptyBg: 'rgba(17, 25, 31, 0.62)',
  line: 'rgba(220, 200, 152, 0.16)',
  lineStrong: 'rgba(240, 196, 108, 0.48)',
  text: '#f2f5f7',
  secondary: '#aeb8c2',
  muted: '#788492',
  gold: '#f0c46c',
  goldDark: '#1b1509',
  emerald: '#1e8a5e',
  danger: '#c94348',
  dangerBg: 'rgba(201, 67, 72, 0.16)',
  aiBadgeBg: 'rgba(56, 162, 232, 0.18)',
  aiBadgeText: '#7ccbf7',
  humanBadgeBg: 'rgba(240, 196, 108, 0.18)',
  humanBadgeText: '#f4cf7e',
};

function formatChips(n: number): string {
  return '$' + Math.max(0, Math.floor(n)).toLocaleString();
}

function detectInitialLocale(bridge?: SpaceBridgeLike, explicitLocale?: string): SupportedLocale {
  if (explicitLocale) return normalizeLocale(explicitLocale);
  if (typeof bridge?.locale === 'string' && bridge.locale.length > 0) {
    return normalizeLocale(bridge.locale);
  }
  try {
    if (typeof nshLocale === 'function') {
      const nshTag = nshLocale();
      if (typeof nshTag === 'string' && nshTag.length > 0) return normalizeLocale(nshTag);
    }
  } catch {
    // Ignore when running outside an active NSH host environment.
  }
  try {
    const intlTag = Intl.DateTimeFormat().resolvedOptions().locale;
    if (intlTag) return normalizeLocale(intlTag);
  } catch {
    // Ignore when Intl is unavailable in hardened runtimes.
  }
  return 'en';
}

function extractPageCoords(ev: NshPointerLikeEvent | undefined): { x: number; y: number } | null {
  if (!ev) return null;
  if (ev.pagePosition && Number.isFinite(ev.pagePosition.x) && Number.isFinite(ev.pagePosition.y)) {
    return ev.pagePosition;
  }
  if (typeof ev.pageX === 'number' && typeof ev.pageY === 'number' && Number.isFinite(ev.pageX) && Number.isFinite(ev.pageY)) {
    return { x: ev.pageX, y: ev.pageY };
  }
  if (ev.position && Number.isFinite(ev.position.x) && Number.isFinite(ev.position.y)) {
    return ev.position;
  }
  if (typeof ev.locationX === 'number' && typeof ev.locationY === 'number') {
    return { x: ev.locationX, y: ev.locationY };
  }
  return null;
}

export interface PokerRoomSurfaceProps {
  bridge?: SpaceBridgeLike;
  locale?: string;
}

export function PokerRoomSurface(props: PokerRoomSurfaceProps = {}): JSX.Element {
  const bridge = props.bridge ?? globalThis.SpaceBridge;

  const hostLocaleOverrideSig = signal<SupportedLocale | null>(
    props.locale ? normalizeLocale(props.locale) : typeof bridge?.locale === 'string' ? normalizeLocale(bridge.locale) : null,
  );
  const resolvedLocale = computed<SupportedLocale>(() => {
    const override = hostLocaleOverrideSig();
    if (override) return override;
    try {
      if (typeof nshLocale === 'function') {
        const tag = nshLocale();
        if (typeof tag === 'string' && tag.length > 0) return normalizeLocale(tag);
      }
    } catch {
      // Fallback below.
    }
    return detectInitialLocale(bridge, props.locale);
  });
  const t = computed(() => getMessages(resolvedLocale()));

  const viewSig = signal<PokerSeatView | null>(null);
  const legalActionsSig = signal<LegalActionDescriptor[]>([]);
  const turnSig = signal<string>('');
  const selfSeatSig = signal<RoomSeatRef | null>(null);
  const errorNoticeSig = signal<string | null>(null);
  const raiseAmountSig = signal<number>(0);
  const pendingActionSig = signal<string | null>(null);
  const pulsePhaseSig = signal<number>(0);
  const ghostMapSig = signal<Record<number, GhostDragEntry>>({});
  const draggingLocalSig = signal<boolean>(false);
  // Table stage bounds in surface coordinates (top bar height = 44 gives accurate initial default before onLayout).
  const tableBoundsSig = signal<{ x: number; y: number; width: number; height: number }>({
    x: 0,
    y: 44,
    width: 920,
    height: 540,
  });

  let requestSeq = 0;
  let lastDatagramSentAt = 0;
  let errorTimer: ReturnType<typeof setTimeout> | null = null;
  let animTimer: ReturnType<typeof setInterval> | null = null;

  function flashError(rawMsg: string): void {
    errorNoticeSig.set(formatErrorMessage(rawMsg, resolvedLocale()));
    if (errorTimer) clearTimeout(errorTimer);
    errorTimer = setTimeout(() => {
      errorNoticeSig.set(null);
      errorTimer = null;
    }, 3200);
  }

  function sendAction(action: string, params: Record<string, unknown> = {}): void {
    if (!bridge || pendingActionSig() !== null) return;
    requestSeq++;
    const requestId = `req-${requestSeq}`;
    pendingActionSig.set(requestId);
    bridge.postMessage({
      type: 'action',
      requestId,
      action,
      params,
      turn: turnSig(),
    });
  }

  function findLegal(actionName: string): LegalActionDescriptor | undefined {
    return legalActionsSig().find((a) => a.action === actionName);
  }

  function clampRaise(next: number): number {
    const view = viewSig();
    if (!view || view.minRaise === null || view.maxRaise === null) return next;
    return Math.max(view.minRaise, Math.min(view.maxRaise, Math.round(next)));
  }

  function toNormalizedTablePoint(ev: NshPointerLikeEvent | undefined): { nx: number; ny: number } {
    const pt = extractPageCoords(ev);
    const b = tableBoundsSig();
    if (!pt || b.width <= 0 || b.height <= 0) {
      return { nx: 0.5, ny: 0.8 };
    }
    const nx = Math.max(0, Math.min(1, (pt.x - b.x) / b.width));
    const ny = Math.max(0, Math.min(1, (pt.y - b.y) / b.height));
    return { nx, ny };
  }

  function emitChipDrag(nx: number, ny: number, amount: number, dragging: boolean): void {
    const view = viewSig();
    if (!bridge?.postBinary || !view || view.mySeatIdx === null) return;
    const now = Date.now();
    if (dragging && now - lastDatagramSentAt < DATAGRAM_MIN_INTERVAL_MS) return;
    lastDatagramSentAt = now;

    const bytes = encodeChipDragDatagram({
      seatIdx: view.mySeatIdx,
      x: nx,
      y: ny,
      amount,
      dragging,
    });
    bridge.postBinary(bytes);

    const nextMap = { ...ghostMapSig() };
    if (dragging) {
      nextMap[view.mySeatIdx] = {
        version: 1,
        seatIdx: view.mySeatIdx,
        x: nx,
        y: ny,
        amount,
        dragging: true,
        updatedAt: now,
      };
    } else {
      delete nextMap[view.mySeatIdx];
    }
    ghostMapSig.set(nextMap);
  }

  if (bridge) {
    const unsubMsg = bridge.onMessage((msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'host_context' || msg.type === 'locale') {
        if (typeof msg.locale === 'string' && msg.locale.trim().length > 0) {
          hostLocaleOverrideSig.set(normalizeLocale(msg.locale));
        }
        return;
      }
      if (msg.type === 'snapshot') {
        if (typeof msg.locale === 'string' && msg.locale.trim().length > 0) {
          hostLocaleOverrideSig.set(normalizeLocale(msg.locale));
        }
        pendingActionSig.set(null);
        viewSig.set(msg.view);
        legalActionsSig.set(Array.isArray(msg.legalActions) ? msg.legalActions : []);
        turnSig.set(msg.turn ?? msg.view?.turn ?? '');
        if (msg.seat) selfSeatSig.set(msg.seat);

        if (msg.view.minRaise !== null && msg.view.maxRaise !== null) {
          const cur = raiseAmountSig();
          if (cur < msg.view.minRaise || cur > msg.view.maxRaise) {
            raiseAmountSig.set(msg.view.minRaise);
          }
        }
      } else if (msg.type === 'action_result') {
        pendingActionSig.set(null);
        if (!msg.ok && msg.error) {
          flashError(msg.error);
        }
      }
    });

    const unsubBin = bridge.onBinary?.((bytes) => {
      const frame = decodeChipDragDatagram(bytes);
      if (!frame) return;
      const now = Date.now();
      const next = { ...ghostMapSig() };
      if (frame.dragging) {
        next[frame.seatIdx] = { ...frame, updatedAt: now };
      } else {
        delete next[frame.seatIdx];
      }
      ghostMapSig.set(next);
    });

    bridge.postMessage({ type: 'ready' });

    cleanup(() => {
      if (typeof unsubMsg === 'function') unsubMsg();
      if (typeof unsubBin === 'function') unsubBin();
    });
  }

  // Run the 20Hz pulse/GC loop only while a seat is actively acting or ghost drags are live.
  const needsTick = computed(() => {
    const v = viewSig();
    return (v !== null && v.actingSeatIdx !== null) || Object.keys(ghostMapSig()).length > 0;
  });
  effect(() => {
    if (!needsTick()) {
      if (animTimer !== null) {
        clearInterval(animTimer);
        animTimer = null;
      }
      return;
    }
    if (animTimer !== null) return;
    animTimer = setInterval(() => {
      pulsePhaseSig.set((pulsePhaseSig() + 0.14) % (Math.PI * 2));
      const ghosts = ghostMapSig();
      const keys = Object.keys(ghosts);
      if (keys.length === 0) return;
      const now = Date.now();
      let changed = false;
      const pruned: Record<number, GhostDragEntry> = {};
      for (const k of keys) {
        const entry = ghosts[Number(k)];
        if (entry && now - entry.updatedAt <= GHOST_TTL_MS) {
          pruned[Number(k)] = entry;
        } else {
          changed = true;
        }
      }
      if (changed) ghostMapSig.set(pruned);
    }, 50);
  });

  cleanup(() => {
    if (animTimer !== null) {
      clearInterval(animTimer);
      animTimer = null;
    }
    if (errorTimer) clearTimeout(errorTimer);
  });

  const activeGhosts = computed(() => Object.values(ghostMapSig()));
  const seatedCount = computed(() => {
    const v = viewSig();
    return v ? v.seats.filter((s) => s !== null).length : 0;
  });

  const isMyTurn = computed(() => {
    const v = viewSig();
    return Boolean(v && v.mySeatIdx !== null && v.actingSeatIdx === v.mySeatIdx);
  });

  const waitingForLabel = computed(() => {
    const msgs = t();
    const v = viewSig();
    if (!v) return msgs.connecting;
    if (v.phase === 'waiting') {
      return seatedCount() < 2 ? msgs.waitingMorePlayers : msgs.readyToDeal;
    }
    if (v.phase === 'showdown') {
      return msgs.handComplete;
    }
    if (v.actingSeatIdx !== null) {
      const actor = v.seats[v.actingSeatIdx];
      if (actor) {
        return msgs.waitingForActor(actor.displayName, actor.kind === 'agent');
      }
    }
    return '';
  });

  function renderSeatBadge(seatIdx: number, seat: PublicSeatView | null, nx: number, ny: number): JSX.Element {
    const msgs = t();
    const loc = resolvedLocale();
    const busy = pendingActionSig() !== null;
    const canSitHere = !seat && !busy && Boolean(findLegal('sit_down'));

    if (!seat) {
      return (
        <View
          onPress={canSitHere ? () => sendAction('sit_down', { seatIdx }) : undefined}
          style={{
            position: 'absolute',
            left: `${(nx * 100).toFixed(2)}%`,
            top: `${(ny * 100).toFixed(2)}%`,
            width: 112,
            height: 44,
            marginLeft: -56,
            marginTop: -22,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: canSitHere ? 'rgba(240, 196, 108, 0.32)' : 'rgba(255, 255, 255, 0.08)',
            backgroundColor: PALETTE.seatEmptyBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: canSitHere ? PALETTE.gold : PALETTE.muted,
            }}
          >
            {canSitHere ? msgs.sitSeat(seatIdx + 1) : msgs.openSeat(seatIdx + 1)}
          </Text>
        </View>
      );
    }

    const isAgent = seat.kind === 'agent';
    const borderColor = seat.isActing
      ? PALETTE.gold
      : seat.isSelf
        ? 'rgba(37, 163, 112, 0.65)'
        : PALETTE.line;
    const actionText = formatSeatAction(seat.lastAction, loc);

    return (
      <View
        style={{
          position: 'absolute',
          left: `${(nx * 100).toFixed(2)}%`,
          top: `${(ny * 100).toFixed(2)}%`,
          width: 132,
          minHeight: 52,
          marginLeft: -66,
          marginTop: -26,
          paddingHorizontal: 10,
          paddingVertical: 6,
          borderRadius: 13,
          borderWidth: seat.isActing ? 1.5 : 1,
          borderColor,
          backgroundColor: seat.isSelf ? PALETTE.seatSelfBg : PALETTE.seatBg,
          opacity: seat.folded ? 0.55 : seat.connected ? 1 : 0.72,
          gap: 3,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 12,
              fontWeight: '700',
              color: PALETTE.text,
              flexShrink: 1,
            }}
          >
            {seat.displayName}
          </Text>
          <View
            style={{
              paddingHorizontal: 5,
              paddingVertical: 1,
              borderRadius: 5,
              backgroundColor: isAgent ? PALETTE.aiBadgeBg : PALETTE.humanBadgeBg,
            }}
          >
            <Text
              style={{
                fontSize: 9,
                fontWeight: '700',
                color: isAgent ? PALETTE.aiBadgeText : PALETTE.humanBadgeText,
              }}
            >
              {isAgent ? msgs.agentTag : seat.isSelf ? msgs.youTag : msgs.humanTag}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text
            style={{
              fontSize: 12,
              fontWeight: '700',
              color: seat.stack > 0 ? PALETTE.gold : PALETTE.danger,
            }}
          >
            {formatChips(seat.stack)}
          </Text>
          {seat.isActing && isAgent ? (
            <Text style={{ fontSize: 10, fontWeight: '600', color: PALETTE.aiBadgeText }}>{msgs.thinking}</Text>
          ) : actionText ? (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 10,
                fontWeight: '600',
                color: seat.folded ? PALETTE.danger : PALETTE.secondary,
              }}
            >
              {actionText}
            </Text>
          ) : null}
        </View>
      </View>
    );
  }

  function handleChipDragStart(ev?: NshPointerLikeEvent): void {
    const view = viewSig();
    if (!view || view.mySeatIdx === null || !isMyTurn() || pendingActionSig() !== null) return;
    draggingLocalSig.set(true);
    const { nx, ny } = toNormalizedTablePoint(ev);
    const dragAmt = view.minRaise !== null ? raiseAmountSig() : Math.max(view.toCall, view.blinds.bigBlind);
    emitChipDrag(nx, ny, dragAmt, true);
  }

  function handleChipDragMove(ev?: NshPointerLikeEvent): void {
    if (!draggingLocalSig()) return;
    const view = viewSig();
    if (!view || view.mySeatIdx === null) return;
    const { nx, ny } = toNormalizedTablePoint(ev);
    const dragAmt = view.minRaise !== null ? raiseAmountSig() : Math.max(view.toCall, view.blinds.bigBlind);
    emitChipDrag(nx, ny, dragAmt, true);
  }

  function handleChipDragEnd(ev?: NshPointerLikeEvent, cancelled = false): void {
    if (!draggingLocalSig()) return;
    draggingLocalSig.set(false);
    const view = viewSig();
    if (!view || view.mySeatIdx === null) return;
    const { nx, ny } = toNormalizedTablePoint(ev);
    emitChipDrag(nx, ny, 0, false);

    if (cancelled || !isMyTurn() || pendingActionSig() !== null) return;

    const droppedIntoPot = ny < 0.68 && nx > 0.22 && nx < 0.78;
    if (!droppedIntoPot) return;

    if (findLegal('raise') && view.minRaise !== null && view.maxRaise !== null) {
      sendAction('raise', { amount: clampRaise(raiseAmountSig()) });
    } else if (findLegal('call')) {
      sendAction('call');
    } else if (findLegal('all_in')) {
      sendAction('all_in');
    }
  }

  return (
    <View
      onMouseMove={handleChipDragMove}
      onMouseUp={(ev: NshPointerLikeEvent) => handleChipDragEnd(ev, false)}
      onPressUp={(ev: NshPointerLikeEvent) => handleChipDragEnd(ev, false)}
      onTouchMove={handleChipDragMove}
      onTouchEnd={(ev: NshPointerLikeEvent) => handleChipDragEnd(ev, false)}
      onTouchCancel={(ev: NshPointerLikeEvent) => handleChipDragEnd(ev, true)}
      style={{
        flex: 1,
        backgroundColor: PALETTE.bg,
        flexDirection: 'column',
      }}
    >
      {/* Top status bar */}
      <View
        style={{
          height: 44,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: PALETTE.headerBg,
          borderBottomWidth: 1,
          borderBottomColor: PALETTE.line,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: PALETTE.text }}>
            {() => {
              const msgs = t();
              const v = viewSig();
              return v && v.handNumber > 0 ? msgs.handNumber(v.handNumber) : msgs.title;
            }}
          </Text>
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: 'rgba(240, 196, 108, 0.14)',
              borderWidth: 1,
              borderColor: 'rgba(240, 196, 108, 0.28)',
            }}
          >
            <Text style={{ fontSize: 10, fontWeight: '700', color: PALETTE.gold }}>
              {() => {
                const phase = viewSig()?.phase ?? 'waiting';
                return t().phases[phase] ?? phase;
              }}
            </Text>
          </View>
          <Text style={{ fontSize: 12, color: PALETTE.muted }}>
            {() => {
              const v = viewSig();
              return v ? `${v.blinds.smallBlind}/${v.blinds.bigBlind}` : '';
            }}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: PALETTE.gold }}>
            {() => t().potLabel(formatChips(viewSig()?.potTotal ?? 0))}
          </Text>
          {() => {
            const msgs = t();
            const v = viewSig();
            if (!v || v.pots.length <= 1) return null;
            return (
              <Text style={{ fontSize: 11, color: PALETTE.secondary }}>
                {v.pots
                  .map((p, idx) =>
                    idx === 0 ? msgs.mainPot(formatChips(p.amount)) : msgs.sidePot(idx, formatChips(p.amount)),
                  )
                  .join(' · ')}
              </Text>
            );
          }}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ fontSize: 12, color: PALETTE.secondary }}>
            {() => t().seatedCount(seatedCount(), viewSig()?.maxSeats ?? 8)}
          </Text>
        </View>
      </View>

      {/* Center table felt canvas + overlaid seat badges */}
      <View
        onLayout={(ev: LayoutBoundsEvent) => {
          const b = ev?.bounds;
          const w = b?.size?.width ?? 0;
          const h = b?.size?.height ?? 0;
          if (w > 0 && h > 0) {
            tableBoundsSig.set({
              x: b?.origin?.x ?? 0,
              y: b?.origin?.y ?? 0,
              width: w,
              height: h,
            });
          }
        }}
        style={{ flex: 1, position: 'relative' }}
      >
        <Canvas
          style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
          draw={(cx: Canvas2DLike, size: CanvasSizeLike) => {
            drawPokerTable(cx, size, {
              view: viewSig(),
              ghostDrags: activeGhosts(),
              pulsePhase: pulsePhaseSig(),
              watermark: t().tableWatermark,
            });
          }}
        />

        {/* Seat badges aligned with canvas ellipse anchors */}
        {() => {
          const v = viewSig();
          if (!v) return null;
          const anchors = computeSeatAnchors(v.maxSeats, v.mySeatIdx);
          return anchors.map((a) => renderSeatBadge(a.seatIdx, v.seats[a.seatIdx] ?? null, a.nx, a.ny));
        }}

        {/* Showdown winner banner */}
        {() => {
          const msgs = t();
          const loc = resolvedLocale();
          const v = viewSig();
          if (!v || v.phase !== 'showdown' || !v.lastResult || v.lastResult.winners.length === 0) {
            return null;
          }
          const top = v.lastResult.winners[0];
          const extraCount = v.lastResult.winners.length - 1;
          const handText = v.lastResult.endedByFold
            ? msgs.allOpponentsFolded
            : top.hand
              ? formatHandCategory(top.hand.categoryName, loc, top.hand.label)
              : msgs.showdownFallback;
          return (
            <View
              style={{
                position: 'absolute',
                top: 14,
                left: '50%',
                marginLeft: -185,
                width: 370,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 14,
                backgroundColor: 'rgba(13, 25, 21, 0.94)',
                borderWidth: 1,
                borderColor: PALETTE.lineStrong,
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: PALETTE.gold }}>
                {extraCount > 0
                  ? msgs.splitPot(top.displayName, extraCount, formatChips(top.wonAmount))
                  : msgs.wonPot(top.displayName, formatChips(top.wonAmount))}
              </Text>
              <Text style={{ fontSize: 11, color: PALETTE.secondary }}>{handText}</Text>
            </View>
          );
        }}

        {/* Transient error toast */}
        {() => {
          const err = errorNoticeSig();
          if (!err) return null;
          return (
            <View
              style={{
                position: 'absolute',
                bottom: 12,
                left: '50%',
                marginLeft: -160,
                width: 320,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: 'rgba(140, 32, 38, 0.92)',
                borderWidth: 1,
                borderColor: 'rgba(255, 160, 165, 0.45)',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: '#fff4f4' }}>{err}</Text>
            </View>
          );
        }}
      </View>

      {/* Bottom action dock (rendered inside a reactive block so style objects stay strictly static) */}
      {() => {
        const msgs = t();
        const loc = resolvedLocale();
        const v = viewSig();
        const myTurn = isMyTurn();
        const busy = pendingActionSig() !== null;
        const dragging = draggingLocalSig();

        const dockStyle = {
          minHeight: 74,
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: PALETTE.panelBg,
          borderTopWidth: 1,
          borderTopColor: myTurn ? PALETTE.lineStrong : PALETTE.line,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        };

        if (!v) {
          return (
            <View style={dockStyle}>
              <Text style={{ fontSize: 13, color: PALETTE.secondary }}>{msgs.connecting}</Text>
            </View>
          );
        }

        if (v.mySeatIdx === null) {
          const sitAction = findLegal('sit_down');
          const sitStack = Number(sitAction?.constraints?.startingStack ?? v.startingStack);
          return (
            <View style={dockStyle}>
              <Text style={{ fontSize: 13, color: PALETTE.secondary }}>
                {msgs.spectating(waitingForLabel())}
              </Text>
              {sitAction ? (
                <View
                  onPress={busy ? undefined : () => sendAction('sit_down')}
                  style={{
                    paddingHorizontal: 18,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: PALETTE.emerald,
                    opacity: busy ? 0.55 : 1,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#ffffff' }}>
                    {msgs.sitDown(formatChips(sitStack))}
                  </Text>
                </View>
              ) : (
                <Text style={{ fontSize: 12, color: PALETTE.muted }}>{msgs.tableFull}</Text>
              )}
            </View>
          );
        }

        if (v.phase === 'waiting' || v.phase === 'showdown') {
          const canStart = Boolean(findLegal('start_hand'));
          const canRebuy = Boolean(findLegal('rebuy'));
          return (
            <View style={dockStyle}>
              <Text style={{ fontSize: 13, color: PALETTE.secondary }}>{waitingForLabel()}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {canRebuy ? (
                  <View
                    onPress={busy ? undefined : () => sendAction('rebuy')}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 10,
                      backgroundColor: PALETTE.gold,
                      opacity: busy ? 0.55 : 1,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: PALETTE.goldDark }}>
                      {msgs.rebuy(formatChips(v.startingStack))}
                    </Text>
                  </View>
                ) : null}
                {canStart ? (
                  <View
                    onPress={busy ? undefined : () => sendAction('start_hand')}
                    style={{
                      paddingHorizontal: 18,
                      paddingVertical: 9,
                      borderRadius: 10,
                      backgroundColor: PALETTE.emerald,
                      opacity: busy ? 0.55 : 1,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#ffffff' }}>
                      {v.handNumber === 0 ? msgs.dealFirstHand : msgs.dealNextHand}
                    </Text>
                  </View>
                ) : null}
                <View
                  onPress={busy ? undefined : () => sendAction('stand_up')}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: PALETTE.line,
                    opacity: busy ? 0.55 : 1,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: PALETTE.secondary }}>{msgs.standUp}</Text>
                </View>
              </View>
            </View>
          );
        }

        if (!myTurn) {
          return (
            <View style={dockStyle}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: PALETTE.secondary }}>
                  {waitingForLabel()}
                </Text>
                {v.myBestHand ? (
                  <View
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderRadius: 8,
                      backgroundColor: 'rgba(240, 196, 108, 0.12)',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: PALETTE.gold }}>
                      {formatHandCategory(v.myBestHand.categoryName, loc, v.myBestHand.label)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View
                onPress={busy ? undefined : () => sendAction('stand_up')}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 9,
                  borderWidth: 1,
                  borderColor: PALETTE.line,
                  opacity: busy ? 0.55 : 1,
                }}
              >
                <Text style={{ fontSize: 12, color: PALETTE.muted }}>{msgs.standUp}</Text>
              </View>
            </View>
          );
        }

        const canCheck = Boolean(findLegal('check'));
        const callAction = findLegal('call');
        const callAmount = Number(callAction?.constraints?.callAmount ?? v.toCall);
        const canRaise = Boolean(findLegal('raise')) && v.minRaise !== null && v.maxRaise !== null;
        const canAllIn = Boolean(findLegal('all_in'));
        const raiseTarget = clampRaise(raiseAmountSig());
        const step = Math.max(1, v.blinds.bigBlind);
        const atMinRaise = v.minRaise !== null && raiseTarget <= v.minRaise;
        const atMaxRaise = v.maxRaise !== null && raiseTarget >= v.maxRaise;
        const halfPot = clampRaise(
          v.currentBet + Math.max(v.blinds.bigBlind, Math.floor((v.potTotal + v.toCall) / 2)),
        );
        const fullPot = clampRaise(v.currentBet + Math.max(v.blinds.bigBlind, v.potTotal + v.toCall));

        return (
          <View style={dockStyle}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                onPress={busy ? undefined : () => sendAction('fold')}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: PALETTE.dangerBg,
                  borderWidth: 1,
                  borderColor: 'rgba(201, 67, 72, 0.55)',
                  opacity: busy ? 0.55 : 1,
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#f6a5a8' }}>{msgs.fold}</Text>
              </View>

              {canCheck ? (
                <View
                  onPress={busy ? undefined : () => sendAction('check')}
                  style={{
                    paddingHorizontal: 18,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: PALETTE.emerald,
                    opacity: busy ? 0.55 : 1,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#ffffff' }}>{msgs.check}</Text>
                </View>
              ) : callAction ? (
                <View
                  onPress={busy ? undefined : () => sendAction('call')}
                  style={{
                    paddingHorizontal: 18,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: PALETTE.emerald,
                    opacity: busy ? 0.55 : 1,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#ffffff' }}>
                    {msgs.call(formatChips(callAmount))}
                  </Text>
                </View>
              ) : null}
            </View>

            {canRaise ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  onPress={busy ? undefined : () => raiseAmountSig.set(v.minRaise!)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: PALETTE.line,
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '600', color: PALETTE.secondary }}>{msgs.minPreset}</Text>
                </View>
                <View
                  onPress={busy ? undefined : () => raiseAmountSig.set(halfPot)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: PALETTE.line,
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '600', color: PALETTE.secondary }}>
                    {msgs.halfPotPreset}
                  </Text>
                </View>
                <View
                  onPress={busy ? undefined : () => raiseAmountSig.set(fullPot)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: PALETTE.line,
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '600', color: PALETTE.secondary }}>{msgs.potPreset}</Text>
                </View>
                <View
                  onPress={busy ? undefined : () => raiseAmountSig.set(v.maxRaise!)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: PALETTE.line,
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '600', color: PALETTE.gold }}>{msgs.allIn}</Text>
                </View>

                <View
                  onPress={busy || atMinRaise ? undefined : () => raiseAmountSig.set(clampRaise(raiseTarget - step))}
                  style={{
                    width: 28,
                    height: 30,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: PALETTE.line,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: busy || atMinRaise ? 0.35 : 1,
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: PALETTE.text }}>−</Text>
                </View>
                <View
                  onPress={busy || atMaxRaise ? undefined : () => raiseAmountSig.set(clampRaise(raiseTarget + step))}
                  style={{
                    width: 28,
                    height: 30,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: PALETTE.line,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: busy || atMaxRaise ? 0.35 : 1,
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: PALETTE.text }}>+</Text>
                </View>

                <View
                  onPress={busy ? undefined : () => sendAction('raise', { amount: raiseTarget })}
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: PALETTE.gold,
                    opacity: busy ? 0.55 : 1,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: PALETTE.goldDark }}>
                    {v.currentBet === 0
                      ? msgs.bet(formatChips(raiseTarget))
                      : msgs.raise(formatChips(raiseTarget))}
                  </Text>
                </View>
              </View>
            ) : canAllIn ? (
              <View
                onPress={busy ? undefined : () => sendAction('all_in')}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: PALETTE.gold,
                  opacity: busy ? 0.55 : 1,
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: PALETTE.goldDark }}>{msgs.allIn}</Text>
              </View>
            ) : null}

            {/* 60Hz live chip-drag puck using NSH press/touch gestures */}
            <View
              onPressDown={handleChipDragStart}
              onTouchStart={handleChipDragStart}
              style={{
                paddingHorizontal: 11,
                paddingVertical: 9,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: dragging ? PALETTE.gold : 'rgba(240, 196, 108, 0.36)',
                backgroundColor: dragging ? 'rgba(240, 196, 108, 0.24)' : 'rgba(240, 196, 108, 0.08)',
                opacity: busy ? 0.5 : 1,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: PALETTE.gold }}>
                {dragging ? msgs.dropOnFelt : msgs.dragChips}
              </Text>
            </View>
          </View>
        );
      }}
    </View>
  );
}

export function activate() {
  return {
    exports: {
      poker: {
        kind: 'room_space',
        render: PokerRoomSurface,
      },
    },
  };
}

// Auto-mount when evaluated directly as a guest bundle inside NSH <PluginSurface>.
if (typeof mount === 'function' && typeof globalThis.SpaceBridge !== 'undefined') {
  mount(PokerRoomSurface);
}

export default PokerRoomSurface;
