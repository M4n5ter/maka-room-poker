import { CHIP_DRAG_DATAGRAM_VERSION } from '../engine/datagram.ts';
import type { PokerSeatView } from '../engine/table.ts';
import {
  formatErrorMessage,
  formatHandCategory,
  formatSeatAction,
  formatTokenCount,
  getMessages,
  normalizeLocale,
  type SupportedLocale,
} from '../i18n.ts';
import {
  PokerSpaceClient,
  type GlobalSpaceWebViewBridge,
  type SnapshotMessage,
  type SpaceEventMessage,
  type SpaceShareableModels,
} from './bridge.ts';
import { PokerWebGLRenderer, type GhostDragState, type SceneScreenAnchors } from './gl-renderer.ts';
import { getSeatWorldAnchor, PokerRagdollWorld } from './ragdoll.ts';

function formatMoney(n: number): string {
  return '$' + Math.max(0, Math.floor(n)).toLocaleString();
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMiniCardHtml(code: string): string {
  const rank = code[0] === 'T' ? '10' : code[0] ?? '?';
  const suitCode = (code[1] ?? '').toLowerCase();
  const suitMap: Record<string, { sym: string; cls: string }> = {
    s: { sym: '♠', cls: 'black' },
    h: { sym: '♥', cls: 'red' },
    d: { sym: '♦', cls: 'red' },
    c: { sym: '♣', cls: 'black' },
  };
  const suit = suitMap[suitCode] ?? { sym: '?', cls: 'black' };
  return `<div class="mini-card ${suit.cls}"><span>${escapeHtml(rank)}</span><span>${suit.sym}</span></div>`;
}

export interface PokerWebViewApp {
  readonly client: PokerSpaceClient;
  readonly world: PokerRagdollWorld;
  dispose(): void;
}

export function mountPokerWebView(
  root: HTMLElement,
  options?: { bridge?: GlobalSpaceWebViewBridge | null },
): PokerWebViewApp {
  root.innerHTML = `
    <canvas id="stage-canvas"></canvas>
    <div id="world-overlay"></div>
    <div class="top-bar" id="top-bar"></div>
    <div class="toast-banner hidden" id="toast-banner"></div>
    <div class="bottom-dock" id="bottom-dock"></div>
    <div class="modal-backdrop hidden" id="modal-root"></div>
  `;

  const canvas = root.querySelector('#stage-canvas') as HTMLCanvasElement;
  const worldOverlay = root.querySelector('#world-overlay') as HTMLDivElement;
  const topBar = root.querySelector('#top-bar') as HTMLDivElement;
  const toastEl = root.querySelector('#toast-banner') as HTMLDivElement;
  const bottomDock = root.querySelector('#bottom-dock') as HTMLDivElement;
  const modalRoot = root.querySelector('#modal-root') as HTMLDivElement;

  const renderer = new PokerWebGLRenderer(canvas);
  const world = new PokerRagdollWorld();
  const ghostDrags = new Map<number, GhostDragState>();

  let locale: SupportedLocale = normalizeLocale(
    (typeof navigator !== 'undefined' ? navigator.language : 'en') || 'en',
  );
  let snapshot: SnapshotMessage | null = null;
  let prevHandNumber = 0;
  let prevCommunityLen = 0;
  let dealtAnimationHandNumber = 0;
  let busy = false;
  let raiseAmount = 40;
  let draggingChips = false;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let botStepTimer: ReturnType<typeof setTimeout> | null = null;
  let rafId = 0;
  let lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let disposed = false;

  // Modal state
  let modalMode: 'none' | 'sponsor' | 'summon' = 'none';
  let shareableModels: SpaceShareableModels | null = null;
  let shareableLoading = false;
  let shareableError: string | null = null;
  let selectedModels: Array<{ connectionId: string; modelId: string; label: string }> = [];
  let selectedBudgetMillions = 50;
  let customBudgetText = '';
  let customPrizeLabel = '';
  let copiedPrompt = false;

  function showToast(text: string, variant: 'info' | 'error' | 'gold' = 'info', ms = 3200): void {
    toastEl.textContent = text;
    toastEl.className = `toast-banner ${variant === 'error' ? 'error' : variant === 'gold' ? 'gold' : ''}`;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, ms);
  }

  async function runAction(action: string, params: Record<string, unknown> = {}, explicitTurn?: string): Promise<void> {
    if (busy) return;
    busy = true;
    renderHud();
    try {
      const res = await client.act(action, params, explicitTurn);
      if (!res.ok && res.error) {
        showToast(formatErrorMessage(res.error, locale), 'error');
      }
    } finally {
      busy = false;
      renderHud();
    }
  }

  function scheduleBotStepIfNeeded(view: PokerSeatView): void {
    if (botStepTimer) {
      clearTimeout(botStepTimer);
      botStepTimer = null;
    }
    if (disposed || view.actingSeatIdx === null) return;
    const acting = view.seats[view.actingSeatIdx];
    if (!acting || !acting.isBot) return;
    const targetTurn = view.turn;
    // Slight stagger based on seated vs spectator to avoid redundant duplicate triggers in multi-client rooms.
    const delayMs = view.mySeatIdx === 0 || view.mySeatIdx !== null ? 720 : 1150;
    botStepTimer = setTimeout(() => {
      botStepTimer = null;
      if (disposed || !snapshot || snapshot.view.turn !== targetTurn) return;
      void client.act('step_bot', {}, targetTurn);
    }, delayMs);
  }

  function triggerOpeningDealOnce(view: PokerSeatView): void {
    if (view.handNumber <= 0 || view.handNumber <= dealtAnimationHandNumber) return;
    dealtAnimationHandNumber = view.handNumber;
    const msgs = getMessages(locale);
    const targets = view.seats
      .filter((s): s is NonNullable<typeof s> => Boolean(s && s.inHand))
      .map((s) => ({
        seatIdx: s.seatIdx,
        cardPos: getSeatWorldAnchor(s.seatIdx, view.mySeatIdx, view.maxSeats).cardPos,
        cards: s.holeCards ?? [null, null],
      }));
    if (targets.length > 0) {
      world.triggerDeal(targets, msgs.controls.dealerDeal, msgs.controls.dealerFaceplant);
    }
  }

  function handleEvent(ev: SpaceEventMessage): void {
    const msgs = getMessages(locale);
    const view = snapshot?.view ?? null;
    const payload = ev.payload ?? {};

    if (ev.kind === 'hand_started' && view) {
      triggerOpeningDealOnce(view);
      return;
    }

    if (ev.kind === 'player_acted' && view) {
      const act = String(payload.action ?? '');
      const seatIdx = typeof payload.seatIdx === 'number' ? payload.seatIdx : -1;
      const anchor = seatIdx >= 0 ? getSeatWorldAnchor(seatIdx, view.mySeatIdx, view.maxSeats) : null;
      if (act === 'fold') {
        world.triggerFoldSigh(msgs.controls.dealerFold, seatIdx);
      } else if (act === 'all_in') {
        if (anchor) world.tossChips(anchor.pos, [0, 0.12, 0.7], 8);
        world.triggerFreakout(msgs.controls.dealerAllIn, 0, seatIdx);
      } else if (act === 'raise') {
        if (anchor) world.tossChips(anchor.pos, anchor.betPos, 5);
        const amt = typeof payload.amount === 'number' ? payload.amount : 0;
        if (amt >= Math.max(120, view.potTotal * 0.7)) {
          world.triggerFreakout(msgs.controls.dealerAllIn, 0, seatIdx);
        }
      } else if (act === 'call') {
        if (anchor) world.tossChips(anchor.pos, anchor.betPos, 3);
      }
      return;
    }

    if (ev.kind === 'prize_pledged') {
      const limit = typeof payload.tokenLimit === 'number' ? payload.tokenLimit : 10_000_000;
      const bricks = Math.max(3, Math.min(8, Math.ceil(limit / 25_000_000) + 2));
      world.triggerFreakout(msgs.controls.dealerTokenRain, bricks);
      showToast(msgs.tokenPot.pledgeSuccess(formatTokenCount(limit)), 'gold', 3800);
      return;
    }

    if (ev.kind === 'prize_escalated') {
      const delta = typeof payload.delta === 'number' ? payload.delta : 20_000_000;
      const bricks = Math.max(4, Math.min(10, Math.ceil(delta / 15_000_000) + 2));
      world.triggerFreakout(msgs.controls.dealerTokenRain, bricks);
      showToast(msgs.tokenPot.escalateSuccess(formatTokenCount(delta)), 'gold', 3800);
      return;
    }

    if (ev.kind === 'prize_rollover') {
      const toastText =
        payload.reason === 'sponsor_won'
          ? msgs.tokenPot.sponsorRolloverToast
          : msgs.tokenPot.rolloverToast;
      showToast(toastText, 'gold', 4200);
      return;
    }

    if (ev.kind === 'showdown' && view) {
      const winners = Array.isArray(payload.winners) ? (payload.winners as Array<{ seatIdx: number }>) : [];
      const winIndices = winners.map((w) => w.seatIdx).filter((n) => typeof n === 'number');
      const primary = winIndices[0] ?? 0;
      const winAnchor = getSeatWorldAnchor(primary, view.mySeatIdx, view.maxSeats);
      world.triggerShowdownSweep(winAnchor.pos, winIndices, msgs.controls.dealerShowdown);
    }
  }

  function handleSnapshot(snap: SnapshotMessage): void {
    const view = snap.view;
    const isNewHand = view.handNumber > prevHandNumber;
    const baseCommunityLen = isNewHand ? 0 : prevCommunityLen;

    snapshot = snap;

    // Sync settled golden token brick count with live pledged pool
    const desiredBricks =
      view.prizePool.totalPledgedTokens > 0
        ? Math.max(2, Math.min(12, Math.ceil(view.prizePool.totalPledgedTokens / 25_000_000) + 1))
        : 0;
    if (view.phase !== 'showdown') {
      world.syncTokenBrickCount(desiredBricks);
    }

    if (isNewHand && view.phase !== 'waiting') {
      triggerOpeningDealOnce(view);
    }
    if (view.communityCards.length > baseCommunityLen) {
      world.triggerStreetDeal(view.communityCards.slice(baseCommunityLen), baseCommunityLen);
    }

    prevHandNumber = view.handNumber;
    prevCommunityLen = view.communityCards.length;

    if (view.minRaise !== null && view.maxRaise !== null) {
      raiseAmount = Math.max(view.minRaise, Math.min(view.maxRaise, raiseAmount || view.minRaise));
    }

    scheduleBotStepIfNeeded(view);
    renderHud();
  }

  const client = new PokerSpaceClient(
    {
      onSnapshot: handleSnapshot,
      onEvent: handleEvent,
      onHostContext: (ctx) => {
        if (ctx.locale) {
          locale = normalizeLocale(ctx.locale);
          renderHud();
        }
      },
      onChipDrag: (frame) => {
        if (!frame.dragging) {
          ghostDrags.delete(frame.seatIdx);
        } else {
          ghostDrags.set(frame.seatIdx, { ...frame, updatedAt: Date.now() });
        }
      },
    },
    options?.bridge,
  );

  async function openSponsorModal(): Promise<void> {
    const msgs = getMessages(locale);
    modalMode = 'sponsor';
    shareableError = null;
    selectedModels = [];
    customPrizeLabel = '';
    customBudgetText = '';
    selectedBudgetMillions = 50;

    if (!client.hasModelShare) {
      shareableModels = null;
      shareableError = msgs.tokenPot.bridgeUnavailable;
      renderModal();
      return;
    }
    shareableLoading = true;
    renderModal();
    try {
      shareableModels = await client.modelShare!.listShareableModels();
      // Auto-select first available local model for frictionless 1-click sponsoring
      const firstConn = shareableModels.connections.find((c) => c.models.length > 0);
      if (firstConn && firstConn.models[0]) {
        selectedModels = [
          {
            connectionId: firstConn.connectionId,
            modelId: firstConn.models[0].id,
            label: firstConn.models[0].label,
          },
        ];
      }
    } catch (err) {
      shareableError = err instanceof Error ? err.message : String(err);
    } finally {
      shareableLoading = false;
      renderModal();
    }
  }

  async function submitSponsorModal(): Promise<void> {
    if (busy || selectedModels.length === 0) return;
    const msgs = getMessages(locale);
    const parsedCustom = Number(customBudgetText.trim());
    const millions =
      customBudgetText.trim() && Number.isFinite(parsedCustom) && parsedCustom > 0
        ? parsedCustom
        : selectedBudgetMillions;
    const tokenLimit = Math.max(1_000_000, Math.round(millions * 1_000_000));
    busy = true;
    renderModal();
    try {
      const res = await client.sponsorTokenPrize({
        models: selectedModels,
        tokenLimit,
        label: customPrizeLabel.trim() || undefined,
      });
      if (!res.ok) {
        shareableError = res.error || 'Failed to sponsor prize';
        showToast(shareableError, 'error');
      } else {
        modalMode = 'none';
        renderModal();
      }
    } catch (err) {
      shareableError = err instanceof Error ? err.message : String(err);
      showToast(shareableError, 'error');
    } finally {
      busy = false;
      renderHud();
      renderModal();
    }
  }

  async function handleEscalate(shareId: string, currentLimit: number, addTokens: number): Promise<void> {
    if (busy) return;
    busy = true;
    renderHud();
    try {
      const res = await client.escalateTokenPrize(shareId, currentLimit + addTokens);
      if (!res.ok && res.error) showToast(res.error, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      busy = false;
      renderHud();
    }
  }

  async function handleClaimAll(): Promise<void> {
    if (busy || !snapshot) return;
    const claimable = snapshot.view.prizePool.claimablePrizes;
    if (claimable.length === 0) return;
    const msgs = getMessages(locale);
    busy = true;
    renderHud();
    try {
      const result = await client.claimWonPrizes(claimable);
      if (result.claimed > 0) {
        showToast(msgs.tokenPot.claimSuccess(result.claimed), 'gold', 4200);
      }
      if (result.errors.length > 0) {
        showToast(result.errors[0]!, 'error');
      }
    } finally {
      busy = false;
      renderHud();
    }
  }

  async function handleRevoke(shareId: string): Promise<void> {
    if (busy) return;
    const msgs = getMessages(locale);
    busy = true;
    renderHud();
    try {
      const res = await client.revokeTokenPrize(shareId);
      if (res.ok) showToast(msgs.tokenPot.revokeSuccess, 'info');
      else if (res.error) showToast(res.error, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      busy = false;
      renderHud();
    }
  }

  function renderTopBar(): void {
    const msgs = getMessages(locale);
    const view = snapshot?.view ?? null;
    if (!view) {
      topBar.innerHTML = `<div class="glass-pill"><span>🃏 ${escapeHtml(msgs.connecting)}</span></div>`;
      return;
    }

    const seatedCount = view.seats.filter(Boolean).length;
    const pool = view.prizePool;
    const pledgedPrizes = pool.prizes.filter((p) => p.status === 'pledged');
    const claimable = pool.claimablePrizes;
    const myPledged = pledgedPrizes.find((p) => p.canEscalate);

    const prizeChipsHtml = pool.prizes
      .slice(0, 4)
      .map((p) => {
        const modelStr = p.models.map((m) => m.label).join(', ');
        const statusTail =
          p.status === 'claimed'
            ? ` · ${escapeHtml(msgs.tokenPot.claimedTag(p.claimedByName ?? ''))}`
            : p.status === 'unlocked'
              ? ` · ${escapeHtml(msgs.tokenPot.unlockedTag(p.assignedWinnerName ?? ''))}`
              : '';
        const revokeBtn = p.canRevoke
          ? `<button class="btn btn-xs btn-danger" data-revoke-share="${escapeHtml(p.shareId)}" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.tokenPot.revokeBtn)}</button>`
          : '';
        return `<div class="prize-chip"><span class="model-tag">${escapeHtml(modelStr)} · ${escapeHtml(formatTokenCount(p.tokenLimit))}</span><span class="muted-text">${escapeHtml(msgs.tokenPot.sponsorBy(p.sponsorName))}${statusTail}</span>${revokeBtn}</div>`;
      })
      .join('');

    const escalateHtml = myPledged
      ? `
        <button class="btn btn-xs btn-fire" data-escalate-share="${escapeHtml(myPledged.shareId)}" data-escalate-cur="${myPledged.tokenLimit}" data-escalate-add="20000000" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.tokenPot.escalateBtn('20M'))}</button>
        <button class="btn btn-xs btn-fire" data-escalate-share="${escapeHtml(myPledged.shareId)}" data-escalate-cur="${myPledged.tokenLimit}" data-escalate-add="50000000" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.tokenPot.escalateBtn('50M'))}</button>
      `
      : '';

    const claimHtml =
      claimable.length > 0
        ? `<button class="btn btn-claim" data-action="claim-all" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.tokenPot.claimAllBtn(formatTokenCount(pool.totalClaimableTokens)))}</button>`
        : pool.pendingClaimCount > 0
          ? `<span class="pending-claim-pill">🎁 ${escapeHtml(formatTokenCount(pool.pendingClaimTokens))} · ${escapeHtml(msgs.phases.showdown)}</span>`
          : '';

    const hasOpenSeat = view.seats.some((s) => s === null);

    topBar.innerHTML = `
      <div class="pill-group">
        <div class="glass-pill">
          <span class="phase-badge">${escapeHtml(msgs.phases[view.phase])}</span>
          <strong>${escapeHtml(view.handNumber > 0 ? msgs.handNumber(view.handNumber) : msgs.title)}</strong>
          <span class="muted-text">${view.blinds.smallBlind}/${view.blinds.bigBlind} · ${escapeHtml(msgs.seatedCount(seatedCount, view.maxSeats))}</span>
        </div>
      </div>

      <div class="prize-banner">
        <div class="prize-banner-row">
          <span class="prize-total">🏆 ${escapeHtml(pool.totalPledgedTokens > 0 ? `${msgs.tokenPot.title}: ${msgs.tokenPot.totalTokens(formatTokenCount(pool.totalPledgedTokens))}` : msgs.tokenPot.emptyTitle)}</span>
          ${claimHtml}
          ${escalateHtml}
          <button class="btn btn-xs btn-gold" data-action="open-sponsor" ${busy ? 'disabled' : ''}>${escapeHtml(pool.totalPledgedTokens > 0 ? msgs.tokenPot.addStakeBtn : msgs.tokenPot.sponsorBtn)}</button>
        </div>
        ${prizeChipsHtml ? `<div class="prize-chips">${prizeChipsHtml}</div>` : ''}
      </div>

      <div class="pill-group">
        ${hasOpenSeat ? `<button class="btn" data-action="add-bot" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.controls.addBot)}</button>` : ''}
        <button class="btn" data-action="open-summon">🤖 ${escapeHtml(msgs.controls.summonAgent)}</button>
        ${view.mySeatIdx !== null ? `<button class="btn btn-danger" data-action="stand-up" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.standUp)}</button>` : ''}
      </div>
    `;
  }

  function renderBottomDock(): void {
    const msgs = getMessages(locale);
    const view = snapshot?.view ?? null;
    if (!view) {
      bottomDock.innerHTML = '';
      return;
    }

    const legal = new Set(snapshot!.legalActions.map((a) => a.action));
    const me = view.mySeatIdx !== null ? view.seats[view.mySeatIdx] : null;
    const parts: string[] = [];

    // Private hole cards + live best hand rank
    if (me && view.myHoleCards && view.myHoleCards.length > 0) {
      const rankBadge = view.myBestHand
        ? `<span class="phase-badge">${escapeHtml(formatHandCategory(view.myBestHand.categoryName, locale, view.myBestHand.label))}</span>`
        : '';
      parts.push(`
        <div class="dock-panel">
          <div class="hole-cards-mini">${view.myHoleCards.map(formatMiniCardHtml).join('')}</div>
          ${rankBadge}
        </div>
      `);
    }

    // Winner summary strip on showdown
    if (view.phase === 'showdown' && view.lastResult && view.lastResult.winners.length > 0) {
      const w0 = view.lastResult.winners[0]!;
      const winText =
        view.lastResult.winners.length > 1
          ? msgs.splitPot(w0.displayName, view.lastResult.winners.length - 1, formatMoney(w0.wonAmount))
          : msgs.wonPot(w0.displayName, formatMoney(w0.wonAmount));
      const detail = view.lastResult.endedByFold
        ? msgs.allOpponentsFolded
        : w0.hand
          ? formatHandCategory(w0.hand.categoryName, locale, w0.hand.label)
          : msgs.showdownFallback;
      parts.push(`
        <div class="dock-panel">
          <strong style="color: var(--gold-bright)">✨ ${escapeHtml(winText)}</strong>
          <span class="muted-text">${escapeHtml(detail)}</span>
        </div>
      `);
    }

    // Primary gameplay actions
    const actionBtns: string[] = [];
    if (legal.has('rebuy')) {
      actionBtns.push(`<button class="btn btn-gold" data-action="rebuy" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.rebuy(formatMoney(view.startingStack)))}</button>`);
    }
    if (legal.has('start_hand')) {
      const lbl = view.handNumber === 0 ? msgs.dealFirstHand : msgs.dealNextHand;
      actionBtns.push(`<button class="btn btn-emerald" data-action="start-hand" ${busy ? 'disabled' : ''}>🃏 ${escapeHtml(lbl)}</button>`);
    }

    if (me && view.actingSeatIdx === me.seatIdx) {
      if (legal.has('fold')) {
        actionBtns.push(`<button class="btn btn-danger" data-action="fold" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.fold)}</button>`);
      }
      if (legal.has('check')) {
        actionBtns.push(`<button class="btn btn-emerald" data-action="check" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.check)}</button>`);
      }
      if (legal.has('call')) {
        const callAmt = Math.min(view.toCall, me.stack);
        actionBtns.push(`<button class="btn btn-emerald" data-action="call" ${busy ? 'disabled' : ''}>${escapeHtml(msgs.call(formatMoney(callAmt)))}</button>`);
      }
      if (legal.has('raise') && view.minRaise !== null && view.maxRaise !== null) {
        const clamped = Math.max(view.minRaise, Math.min(view.maxRaise, raiseAmount));
        raiseAmount = clamped;
        const halfPot = Math.min(view.maxRaise, Math.max(view.minRaise, Math.round(view.currentBet + view.potTotal * 0.5)));
        const fullPot = Math.min(view.maxRaise, Math.max(view.minRaise, view.currentBet + view.potTotal));
        const lbl = view.currentBet === 0 ? msgs.bet(formatMoney(clamped)) : msgs.raise(formatMoney(clamped));
        actionBtns.push(`
          <div class="raise-controls">
            <button class="btn btn-xs" data-preset="${view.minRaise}">${escapeHtml(msgs.minPreset)}</button>
            <button class="btn btn-xs" data-preset="${halfPot}">${escapeHtml(msgs.halfPotPreset)}</button>
            <button class="btn btn-xs" data-preset="${fullPot}">${escapeHtml(msgs.potPreset)}</button>
            <input class="raise-slider" id="raise-slider" type="range" min="${view.minRaise}" max="${view.maxRaise}" step="${Math.max(1, view.blinds.smallBlind)}" value="${clamped}" />
            <button class="btn btn-gold" data-action="raise" ${busy ? 'disabled' : ''}>${escapeHtml(lbl)}</button>
            <div class="chip-drag-pad ${draggingChips ? 'dragging' : ''}" id="chip-drag-pad">${escapeHtml(draggingChips ? msgs.dropOnFelt : msgs.dragChips)}</div>
          </div>
        `);
      }
      if (legal.has('all_in')) {
        actionBtns.push(`<button class="btn btn-fire" data-action="all-in" ${busy ? 'disabled' : ''}>🔥 ${escapeHtml(msgs.allIn)}</button>`);
      }
    } else if (view.actingSeatIdx !== null) {
      const actor = view.seats[view.actingSeatIdx];
      if (actor) {
        actionBtns.push(`<span class="muted-text">${escapeHtml(msgs.waitingForActor(actor.displayName, actor.kind === 'agent'))}</span>`);
      }
    } else if (!legal.has('start_hand')) {
      const statusText = !me
        ? msgs.spectating(msgs.waitingMorePlayers)
        : msgs.waitingMorePlayers;
      actionBtns.push(`<span class="muted-text">${escapeHtml(statusText)}</span>`);
    }

    // Quick comic taunt buttons when seated
    if (me && legal.has('table_talk')) {
      const tauntBtns = msgs.controls.taunts
        .map((t) => `<button class="btn btn-xs" data-taunt="${escapeHtml(t)}">${escapeHtml(t)}</button>`)
        .join('');
      actionBtns.push(`<div class="raise-controls">${tauntBtns}</div>`);
    }

    if (actionBtns.length > 0) {
      parts.push(`<div class="dock-panel">${actionBtns.join('')}</div>`);
    }

    bottomDock.innerHTML = parts.join('');

    const slider = bottomDock.querySelector('#raise-slider') as HTMLInputElement | null;
    if (slider) {
      slider.addEventListener('input', () => {
        raiseAmount = Number(slider.value);
        const raiseBtn = bottomDock.querySelector('[data-action="raise"]');
        if (raiseBtn && view) {
          raiseBtn.textContent =
            view.currentBet === 0 ? msgs.bet(formatMoney(raiseAmount)) : msgs.raise(formatMoney(raiseAmount));
        }
      });
    }

    const dragPad = bottomDock.querySelector('#chip-drag-pad') as HTMLDivElement | null;
    if (dragPad && me) {
      dragPad.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        draggingChips = true;
        dragPad.classList.add('dragging');
        dragPad.textContent = msgs.dropOnFelt;
        const rect = canvas.getBoundingClientRect();
        const sendPos = (e: PointerEvent, dragging: boolean) => {
          const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
          const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
          client.sendChipDrag({
            version: CHIP_DRAG_DATAGRAM_VERSION,
            seatIdx: me.seatIdx,
            x: nx,
            y: ny,
            amount: raiseAmount,
            dragging,
          });
        };
        sendPos(ev, true);
        const onMove = (e: PointerEvent) => sendPos(e, true);
        const onUp = (e: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          draggingChips = false;
          sendPos(e, false);
          // Drop onto the center felt commits the raise!
          const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
          if (ny < 0.78) {
            void runAction('raise', { amount: raiseAmount });
          } else {
            renderBottomDock();
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
  }

  function renderModal(): void {
    const msgs = getMessages(locale);
    if (modalMode === 'none') {
      modalRoot.classList.add('hidden');
      modalRoot.innerHTML = '';
      return;
    }

    modalRoot.classList.remove('hidden');

    if (modalMode === 'summon') {
      modalRoot.innerHTML = `
        <div class="modal-card">
          <div class="modal-title">
            <span>🤖 ${escapeHtml(msgs.controls.summonAgentTitle)}</span>
            <button class="btn btn-xs" data-modal-close>✕</button>
          </div>
          <div class="prompt-box">${escapeHtml(msgs.controls.summonAgentPrompt)}</div>
          <div class="modal-footer">
            <button class="btn btn-gold" data-copy-prompt>${escapeHtml(copiedPrompt ? msgs.controls.summonAgentCopied : msgs.controls.summonAgentCopy)}</button>
            <button class="btn" data-modal-close>${escapeHtml(msgs.tokenPot.cancel)}</button>
          </div>
        </div>
      `;
      return;
    }

    // Sponsor Token Prize Pool modal
    const flatModels: Array<{ connectionId: string; connectionName: string; modelId: string; label: string }> = [];
    if (shareableModels) {
      for (const conn of shareableModels.connections) {
        for (const m of conn.models) {
          flatModels.push({
            connectionId: conn.connectionId,
            connectionName: conn.connectionName,
            modelId: m.id,
            label: m.label,
          });
        }
      }
    }

    const modelsHtml = shareableLoading
      ? `<div class="muted-text">${escapeHtml(msgs.tokenPot.loadingModels)}</div>`
      : shareableError
        ? `<div style="color: var(--danger)">${escapeHtml(shareableError)}</div>`
        : flatModels.length === 0
          ? `<div class="muted-text">${escapeHtml(msgs.tokenPot.noModels)}</div>`
          : `<div class="model-list">${flatModels
              .map((m) => {
                const isSel = selectedModels.some(
                  (s) => s.connectionId === m.connectionId && s.modelId === m.modelId,
                );
                return `<div class="model-option ${isSel ? 'selected' : ''}" data-toggle-conn="${escapeHtml(m.connectionId)}" data-toggle-model="${escapeHtml(m.modelId)}" data-toggle-label="${escapeHtml(m.label)}">
                  <div><strong>${escapeHtml(m.label)}</strong><div class="muted-text">${escapeHtml(m.connectionName)}</div></div>
                  <span>${isSel ? '✓' : '+'}</span>
                </div>`;
              })
              .join('')}</div>`;

    const presets = [10, 50, 100, 500];
    const presetsHtml = presets
      .map(
        (m) =>
          `<button class="btn ${selectedBudgetMillions === m && !customBudgetText ? 'btn-gold' : ''}" data-budget-m="${m}">${m}M</button>`,
      )
      .join('');

    modalRoot.innerHTML = `
      <div class="modal-card">
        <div class="modal-title">
          <span>🏆 ${escapeHtml(msgs.tokenPot.modalTitle)}</span>
          <button class="btn btn-xs" data-modal-close>✕</button>
        </div>

        <div>
          <div class="modal-section-label">${escapeHtml(msgs.tokenPot.selectModels)}</div>
          ${modelsHtml}
        </div>

        <div>
          <div class="modal-section-label">${escapeHtml(msgs.tokenPot.selectBudget)}</div>
          <div class="budget-presets">${presetsHtml}</div>
          <input class="text-input" style="margin-top: 8px" id="custom-budget-input" type="number" min="1" step="1" placeholder="${escapeHtml(msgs.tokenPot.customBudgetPlaceholder)}" value="${escapeHtml(customBudgetText)}" />
        </div>

        <div>
          <input class="text-input" id="custom-label-input" type="text" maxlength="64" placeholder="${escapeHtml(msgs.tokenPot.labelPlaceholder)}" value="${escapeHtml(customPrizeLabel)}" />
        </div>

        <div class="modal-footer">
          <button class="btn" data-modal-close>${escapeHtml(msgs.tokenPot.cancel)}</button>
          <button class="btn btn-gold" data-confirm-sponsor ${busy || selectedModels.length === 0 ? 'disabled' : ''}>🏆 ${escapeHtml(msgs.tokenPot.confirmPledge)}</button>
        </div>
      </div>
    `;

    const budgetInput = modalRoot.querySelector('#custom-budget-input') as HTMLInputElement | null;
    budgetInput?.addEventListener('input', () => {
      customBudgetText = budgetInput.value;
    });
    const labelInput = modalRoot.querySelector('#custom-label-input') as HTMLInputElement | null;
    labelInput?.addEventListener('input', () => {
      customPrizeLabel = labelInput.value;
    });
  }

  function renderHud(): void {
    renderTopBar();
    renderBottomDock();
  }

  let lastOverlaySig = '';

  function renderWorldOverlays(anchors: SceneScreenAnchors): void {
    const msgs = getMessages(locale);
    const view = snapshot?.view ?? null;
    if (!view) {
      if (lastOverlaySig !== '') {
        worldOverlay.innerHTML = '';
        lastOverlaySig = '';
      }
      return;
    }

    const posMap = new Map<string, { x: number; y: number }>();
    const items: Array<{ key: string; html: string; x: number; y: number }> = [];
    const domSizeMap = new Map<string, { w: number; h: number }>();
    const existingNodes = worldOverlay.querySelectorAll('[data-anchor-key]');
    for (let i = 0; i < existingNodes.length; i++) {
      const el = existingNodes[i] as HTMLElement;
      const k = el.getAttribute('data-anchor-key');
      if (k && el.offsetWidth > 0 && el.offsetHeight > 0) {
        domSizeMap.set(k, { w: el.offsetWidth, h: el.offsetHeight });
      }
    }

    // Compute real viewport safe bounds dynamically from topBar & bottomDock so zero badges clip or overlap!
    const rootRect = root.getBoundingClientRect();
    const viewW = rootRect.width || (typeof window !== 'undefined' ? window.innerWidth : 1200);
    const viewH = rootRect.height || (typeof window !== 'undefined' ? window.innerHeight : 820);
    const topBarRect = topBar.getBoundingClientRect();
    const dockRect = bottomDock.getBoundingClientRect();
    const topSafeY = Math.max(96, (topBarRect.height > 0 ? topBarRect.bottom - rootRect.top : 84) + 16);
    const dockTopRel = dockRect.height > 0 ? dockRect.top - rootRect.top : viewH - 16;
    const dockLeftRel = dockRect.width > 0 ? dockRect.left - rootRect.left : viewW * 0.2;
    const dockRightRel = dockRect.width > 0 ? dockRect.right - rootRect.left : viewW * 0.8;
    const bottomSafeOpenY = Math.min(viewH - 44, dockTopRel - 28);
    const bottomSafeSeatY = Math.min(viewH - 54, dockTopRel - 38);
    const safePadX = 82;
    const clampX = (x: number) => Math.max(safePadX, Math.min(viewW - safePadX, x));
    const clampY = (y: number, maxY: number) => Math.max(topSafeY, Math.min(maxY, y));

    interface RectBox {
      x: number;
      y: number;
      w: number;
      h: number;
    }
    const obstacles: RectBox[] = [];
    const overlapArea = (a: RectBox, b: RectBox): number => {
      const dx = Math.min(a.x + a.w * 0.5, b.x + b.w * 0.5) - Math.max(a.x - a.w * 0.5, b.x - b.w * 0.5);
      if (dx <= 0) return 0;
      const dy = Math.min(a.y + a.h * 0.5, b.y + b.h * 0.5) - Math.max(a.y - a.h * 0.5, b.y - b.h * 0.5);
      return dy <= 0 ? 0 : dx * dy;
    };

    if (world.dealerSpeech && anchors.dealerBubble.visible) {
      const dx = Math.max(130, Math.min(viewW - 130, anchors.dealerBubble.x));
      const dy = Math.max(topSafeY - 10, anchors.dealerBubble.y);
      const sz = domSizeMap.get('dealer-bubble') ?? {
        w: Math.min(250, Math.max(110, world.dealerSpeech.length * 7.5 + 28)),
        h: 30,
      };
      obstacles.push({ x: dx, y: dy, w: sz.w + 10, h: sz.h + 8 });
      items.push({
        key: 'dealer-bubble',
        x: dx,
        y: dy,
        html: `<div class="anchor-el speech-bubble dealer-bubble" data-anchor-key="dealer-bubble">${escapeHtml(world.dealerSpeech)}</div>`,
      });
    }

    if (view.potTotal > 0 && anchors.potCenter.visible) {
      items.push({
        key: 'pot-center',
        x: anchors.potCenter.x,
        y: anchors.potCenter.y,
        html: `<div class="anchor-el pot-anchor" data-anchor-key="pot-center">${escapeHtml(msgs.potLabel(formatMoney(view.potTotal)))}</div>`,
      });
    }

    // Reserve board & seat hole-card footprints as soft keep-out zones so speech bubbles never cover cards
    const cardKeepOuts: RectBox[] = [];
    if (view.communityCards.length > 0 && anchors.boardCenter.visible) {
      const boardW = Math.min(viewW * 0.44, Math.max(260, viewW * 0.34));
      const boardH = Math.min(110, Math.max(76, viewH * 0.13));
      cardKeepOuts.push({ x: anchors.boardCenter.x, y: anchors.boardCenter.y, w: boardW, h: boardH });
    }

    const winnerSet = new Set(view.lastResult?.winners.map((w) => w.seatIdx) ?? []);
    const handActive = view.phase !== 'waiting' && view.phase !== 'showdown';
    const pendingBubbles: Array<{
      seatIdx: number;
      key: string;
      text: string;
      anchorX: number;
      anchorY: number;
      badgeX: number;
      badgeY: number;
      badgeW: number;
      badgeH: number;
    }> = [];

    for (const sa of anchors.seats) {
      const seat = view.seats[sa.seatIdx];
      if (!sa.badge.visible) continue;
      if (!seat) {
        if (view.mySeatIdx === null) {
          const k = `open-${sa.seatIdx}`;
          const ox = clampX(sa.badge.x);
          const oy = clampY(sa.badge.y, bottomSafeOpenY);
          const sz = domSizeMap.get(k) ?? { w: 108, h: 32 };
          obstacles.push({ x: ox, y: oy, w: sz.w + 8, h: sz.h + 8 });
          items.push({
            key: k,
            x: ox,
            y: oy,
            html: `<button class="anchor-el seat-open-btn" data-anchor-key="${k}" data-sit-seat="${sa.seatIdx}">+ ${escapeHtml(msgs.sitSeat(sa.seatIdx + 1))}</button>`,
          });
        }
        continue;
      }

      const roleBadge = seat.isSelf
        ? `<span class="role-tag you">${escapeHtml(msgs.youTag)}</span>`
        : seat.isBot
          ? `<span class="role-tag bot">${escapeHtml(msgs.controls.botTag)}</span>`
          : seat.kind === 'agent'
            ? `<span class="role-tag ai">${escapeHtml(msgs.agentTag)}</span>`
            : '';

      const actLabel = seat.lastAction ? formatSeatAction(seat.lastAction, locale) : seat.isActing ? msgs.thinking : '';
      const removeBotBtn =
        seat.isBot && !handActive
          ? `<button class="remove-bot-btn" title="${escapeHtml(msgs.controls.removeBot)}" data-remove-bot="${seat.seatIdx}">×</button>`
          : '';

      const cls = [
        'anchor-el',
        'seat-badge',
        seat.isActing ? 'acting' : '',
        seat.folded ? 'folded' : '',
        winnerSet.has(seat.seatIdx) && view.phase === 'showdown' ? 'winner' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const bk = `seat-${sa.seatIdx}`;
      const bx = clampX(sa.badge.x);
      const by = clampY(sa.badge.y, bottomSafeSeatY);
      const bsz = domSizeMap.get(bk) ?? {
        w: Math.min(156, Math.max(110, seat.displayName.length * 7.6 + 46)),
        h: actLabel ? 62 : 46,
      };
      obstacles.push({ x: bx, y: by, w: bsz.w + 10, h: bsz.h + 10 });

      items.push({
        key: bk,
        x: bx,
        y: by,
        html: `<div class="${cls}" data-anchor-key="${bk}">${removeBotBtn}<div class="seat-name-row">${roleBadge}<span>${escapeHtml(seat.displayName)}</span></div><div class="seat-stack">${escapeHtml(formatMoney(seat.stack))}</div>${actLabel ? `<div class="seat-action-tag">${escapeHtml(actLabel)}</div>` : ''}</div>`,
      });

      if (seat.streetBet > 0 && sa.bet.visible) {
        const betk = `bet-${sa.seatIdx}`;
        items.push({
          key: betk,
          x: sa.bet.x,
          y: sa.bet.y,
          html: `<div class="anchor-el bet-pill" data-anchor-key="${betk}">${escapeHtml(formatMoney(seat.streetBet))}</div>`,
        });
      }

      if (seat.cardCount > 0 && !seat.folded && sa.card.visible) {
        const cw = Math.min(130, Math.max(92, viewW * 0.105));
        const ch = Math.min(82, Math.max(60, viewH * 0.105));
        cardKeepOuts.push({ x: sa.card.x, y: sa.card.y, w: cw, h: ch });
      }

      if (seat.speechBubble && sa.bubble.visible) {
        pendingBubbles.push({
          seatIdx: sa.seatIdx,
          key: `bub-${sa.seatIdx}`,
          text: seat.speechBubble.text,
          anchorX: sa.bubble.x,
          anchorY: sa.bubble.y,
          badgeX: bx,
          badgeY: by,
          badgeW: bsz.w,
          badgeH: bsz.h,
        });
      }
    }

    // Reserve the actual bottomDock rectangle as a bubble obstacle instead of clipping open left/right corners
    if (dockRect.width > 0 && dockRect.height > 0) {
      obstacles.push({
        x: (dockLeftRel + dockRightRel) * 0.5,
        y: dockTopRel + dockRect.height * 0.5,
        w: dockRect.width + 12,
        h: dockRect.height + 10,
      });
    }

    // Place speech bubbles in a second pass with deterministic outward-first avoidance against badges, cards, dock & bubbles
    const bubMinY = Math.max(66, (topBarRect.height > 0 ? topBarRect.bottom - rootRect.top : 56) + 18);
    const bubMaxY = viewH - 22;
    for (const pb of pendingBubbles) {
      const sz = domSizeMap.get(pb.key) ?? {
        w: Math.min(154, Math.max(76, pb.text.length * 7.2 + 24)),
        h: 28,
      };
      const halfW = sz.w * 0.5;
      const minX = halfW + 10;
      const maxX = viewW - halfW - 10;
      const clampBX = (x: number) => Math.max(minX, Math.min(maxX, x));
      const clampBY = (y: number) => Math.max(bubMinY, Math.min(bubMaxY, y));

      const outward = pb.badgeX < viewW * 0.5 ? -1 : 1;
      const baseX = clampBX(pb.anchorX);
      const baseY = clampBY(pb.anchorY);
      const sideOutX = clampBX(pb.badgeX + outward * (pb.badgeW * 0.5 + halfW + 10));
      const sideInX = clampBX(pb.badgeX - outward * (pb.badgeW * 0.5 + halfW + 10));
      const aboveBadgeY = clampBY(pb.badgeY - pb.badgeH * 0.5 - sz.h * 0.5 - 8);
      const belowBadgeY = clampBY(pb.badgeY + pb.badgeH * 0.5 + sz.h * 0.5 + 8);

      const candidates: Array<{ x: number; y: number }> = [
        // 1. Directly above clay head (ideal for upper & mid seats)
        { x: baseX, y: baseY },
        { x: clampBX(baseX + outward * 28), y: baseY },
        { x: clampBX(baseX + outward * 28), y: clampBY(baseY - 22) },
        // 2. Just below or beside the seat's own badge in open outer margin (ideal for lower & bottom seats)
        { x: clampBX(pb.badgeX), y: belowBadgeY },
        { x: clampBX(pb.badgeX + outward * 24), y: belowBadgeY },
        { x: sideOutX, y: clampBY(pb.badgeY) },
        { x: sideOutX, y: clampBY(pb.badgeY - 22) },
        { x: sideOutX, y: clampBY(pb.badgeY + 22) },
        // 3. Above own badge / slightly outward
        { x: clampBX(pb.badgeX), y: aboveBadgeY },
        { x: clampBX(pb.badgeX + outward * 36), y: aboveBadgeY },
        { x: clampBX(pb.badgeX - outward * 24), y: belowBadgeY },
        // 4. Outer corner fallback or inward beside badge (only if clear of cards)
        { x: clampBX(pb.badgeX + outward * 64), y: clampBY(pb.badgeY + 34) },
        { x: sideInX, y: clampBY(pb.badgeY) },
        { x: sideInX, y: clampBY(pb.badgeY + 24) },
        { x: clampBX(baseX - outward * 48), y: baseY },
      ];

      let best = candidates[0]!;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const c of candidates) {
        const box: RectBox = { x: c.x, y: c.y, w: sz.w + 8, h: sz.h + 6 };
        let hardPenalty = 0;
        for (const ob of obstacles) {
          hardPenalty += overlapArea(box, ob);
        }
        let cardPenalty = 0;
        for (const cb of cardKeepOuts) {
          cardPenalty += overlapArea(box, cb);
        }
        const dist = Math.hypot(c.x - pb.badgeX, c.y - (pb.badgeY - 20));
        const score = hardPenalty * 2000 + cardPenalty * 400 + dist;
        if (score < bestScore) {
          bestScore = score;
          best = c;
          if (hardPenalty === 0 && cardPenalty === 0 && dist < 85) break;
        }
      }

      obstacles.push({ x: best.x, y: best.y, w: sz.w + 8, h: sz.h + 6 });
      items.push({
        key: pb.key,
        x: best.x,
        y: best.y,
        html: `<div class="anchor-el speech-bubble" data-anchor-key="${pb.key}">${escapeHtml(pb.text)}</div>`,
      });
    }

    const sig = items.map((it) => it.html).join('|');
    if (sig !== lastOverlaySig) {
      lastOverlaySig = sig;
      worldOverlay.innerHTML = items.map((it) => it.html).join('');
    }

    for (const it of items) {
      posMap.set(it.key, { x: it.x, y: it.y });
    }
    const nodes = worldOverlay.querySelectorAll('[data-anchor-key]');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i] as HTMLElement;
      const k = el.getAttribute('data-anchor-key') || '';
      const p = posMap.get(k);
      if (p) {
        el.style.left = `${p.x.toFixed(1)}px`;
        el.style.top = `${p.y.toFixed(1)}px`;
      }
    }
  }

  // Delegated click handlers (clean, zero listener leaks across re-renders)
  root.addEventListener('click', (ev) => {
    const target = (ev.target as HTMLElement | null)?.closest('button, [data-toggle-model]') as HTMLElement | null;
    if (!target) return;

    const sitSeat = target.getAttribute('data-sit-seat');
    if (sitSeat !== null) {
      void runAction('sit_down', { seatIdx: Number(sitSeat) });
      return;
    }

    const remBot = target.getAttribute('data-remove-bot');
    if (remBot !== null) {
      void runAction('remove_bot', { seatIdx: Number(remBot) });
      return;
    }

    const preset = target.getAttribute('data-preset');
    if (preset !== null) {
      raiseAmount = Number(preset);
      renderBottomDock();
      return;
    }

    const taunt = target.getAttribute('data-taunt');
    if (taunt !== null) {
      void runAction('table_talk', { text: taunt });
      return;
    }

    const escShare = target.getAttribute('data-escalate-share');
    if (escShare) {
      const cur = Number(target.getAttribute('data-escalate-cur') || '0');
      const add = Number(target.getAttribute('data-escalate-add') || '20000000');
      void handleEscalate(escShare, cur, add);
      return;
    }

    const revShare = target.getAttribute('data-revoke-share');
    if (revShare) {
      void handleRevoke(revShare);
      return;
    }

    const toggleModel = target.getAttribute('data-toggle-model');
    if (toggleModel) {
      const connId = target.getAttribute('data-toggle-conn') || '';
      const label = target.getAttribute('data-toggle-label') || toggleModel;
      const idx = selectedModels.findIndex((m) => m.connectionId === connId && m.modelId === toggleModel);
      if (idx >= 0) selectedModels.splice(idx, 1);
      else selectedModels.push({ connectionId: connId, modelId: toggleModel, label });
      renderModal();
      return;
    }

    const budgetM = target.getAttribute('data-budget-m');
    if (budgetM) {
      selectedBudgetMillions = Number(budgetM);
      customBudgetText = '';
      renderModal();
      return;
    }

    if (target.hasAttribute('data-modal-close')) {
      modalMode = 'none';
      copiedPrompt = false;
      renderModal();
      return;
    }

    if (target.hasAttribute('data-confirm-sponsor')) {
      void submitSponsorModal();
      return;
    }

    if (target.hasAttribute('data-copy-prompt')) {
      const prompt = getMessages(locale).controls.summonAgentPrompt;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(prompt).catch(() => undefined);
      }
      copiedPrompt = true;
      renderModal();
      return;
    }

    const act = target.getAttribute('data-action');
    switch (act) {
      case 'open-sponsor':
        void openSponsorModal();
        break;
      case 'open-summon':
        modalMode = 'summon';
        copiedPrompt = false;
        renderModal();
        break;
      case 'claim-all':
        void handleClaimAll();
        break;
      case 'add-bot':
        void runAction('add_bot', {});
        break;
      case 'stand-up':
        void runAction('stand_up', {});
        break;
      case 'rebuy':
        void runAction('rebuy', {});
        break;
      case 'start-hand':
        void runAction('start_hand', {});
        break;
      case 'fold':
        void runAction('fold', {});
        break;
      case 'check':
        void runAction('check', {});
        break;
      case 'call':
        void runAction('call', {});
        break;
      case 'raise':
        void runAction('raise', { amount: raiseAmount });
        break;
      case 'all-in':
        void runAction('all_in', {});
        break;
    }
  });

  function syncCanvasSize(): void {
    const rect = root.getBoundingClientRect();
    const w = rect.width || (typeof window !== 'undefined' ? window.innerWidth : 960);
    const h = rect.height || (typeof window !== 'undefined' ? window.innerHeight : 560);
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    renderer.resize(w, h, dpr);
  }

  let lastOverlayTick = 0;
  function tick(now: number): void {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    syncCanvasSize();
    const view = snapshot?.view ?? null;
    const lookTarget =
      view && view.actingSeatIdx !== null
        ? getSeatWorldAnchor(view.actingSeatIdx, view.mySeatIdx, view.maxSeats).pos
        : null;
    const seatStates = view
      ? view.seats.map((s) =>
          s ? { seatIdx: s.seatIdx, isActing: s.isActing, folded: s.folded, allIn: s.allIn } : null,
        )
      : [];

    world.step(dt, lookTarget, seatStates);
    const anchors = renderer.render(world, view, Array.from(ghostDrags.values()));

    // Throttle DOM overlay sync to ~30Hz while WebGL2 runs at full 60fps
    if (now - lastOverlayTick >= 33) {
      lastOverlayTick = now;
      renderWorldOverlays(anchors);
    }

    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }
  }

  renderHud();
  syncCanvasSize();
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tick);
  }

  const onResize = () => syncCanvasSize();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', onResize);
  }

  return {
    client,
    world,
    dispose() {
      disposed = true;
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      if (toastTimer) clearTimeout(toastTimer);
      if (botStepTimer) clearTimeout(botStepTimer);
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', onResize);
      }
      client.dispose();
    },
  };
}

// Auto-mount inside Maka WebView document
if (typeof document !== 'undefined') {
  const boot = () => {
    const appEl = document.getElementById('app');
    if (appEl && !appEl.dataset.pokerMounted) {
      appEl.dataset.pokerMounted = '1';
      const instance = mountPokerWebView(appEl);
      (window as unknown as { __pokerApp?: PokerWebViewApp }).__pokerApp = instance;
      window.addEventListener('pagehide', () => instance.dispose(), { once: true });
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
