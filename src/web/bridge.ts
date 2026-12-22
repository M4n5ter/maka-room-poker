import { decodeChipDragDatagram, encodeChipDragDatagram, type ChipDragFrame } from '../engine/datagram.ts';
import type { LegalActionDescriptor, PokerSeatView, RoomSeatRef, TokenPrizeModelRef } from '../engine/table.ts';

export interface SpaceShareableModels {
  connections: Array<{
    connectionId: string;
    connectionName: string;
    models: Array<{ id: string; label: string }>;
  }>;
  externalAgents: Array<{ id: string; name: string }>;
}

export interface SpaceShareSummary {
  shareId: string;
  label: string;
  tokenLimit: number | null;
  tokensUsed: number;
  expiresAtMs: number | null;
  status: string;
}

export interface SpaceShareSource extends SpaceShareSummary {
  sourceId: string;
  providerName: string;
  connectionStatus: string;
}

export interface SpaceModelShareClient {
  listShareableModels(): Promise<SpaceShareableModels>;
  createInvite(input: {
    models: Array<{ connectionId: string; modelId: string }>;
    tokenLimit?: number | null;
    expiresAtMs?: number | null;
    label?: string;
  }): Promise<SpaceShareSummary & { inviteToken: string }>;
  updateShareLimit(input: {
    shareId: string;
    tokenLimit?: number | null;
    expiresAtMs?: number | null;
  }): Promise<SpaceShareSummary>;
  acceptInvite(input: { inviteToken: string }): Promise<SpaceShareSource>;
  listShares(): Promise<{ shares: SpaceShareSummary[]; sources: SpaceShareSource[] }>;
  revokeShare(input: { shareId: string }): Promise<{ revoked: boolean }>;
}

export interface SpaceWebViewHostContext {
  locale?: string;
  theme?: 'light' | 'dark' | string;
  spaceId?: string;
  roomId?: string;
  runtime?: 'webview' | string;
  isCommunity?: boolean;
}

export interface GlobalSpaceWebViewBridge {
  readonly hostContext?: SpaceWebViewHostContext;
  readonly modelShare?: SpaceModelShareClient;
  ready?(): void;
  send?(payload: unknown): void;
  postMessage?(payload: unknown): void;
  sendBinary?(bytes: Uint8Array | ArrayBuffer): void;
  postBinary?(bytes: Uint8Array | ArrayBuffer): void;
  onMessage(cb: (msg: unknown) => void): () => void;
  onBinary(cb: (bytes: Uint8Array) => void): () => void;
}

export interface SnapshotMessage {
  type: 'snapshot';
  spaceId: string;
  seat: RoomSeatRef;
  members: RoomSeatRef[];
  view: PokerSeatView;
  legalActions: LegalActionDescriptor[];
  turn: string;
}

export interface SpaceEventMessage {
  type: 'event';
  kind: string;
  payload?: Record<string, unknown>;
}

export interface ActionResultMessage {
  type: 'action_result';
  requestId?: string;
  ok: boolean;
  result?: unknown;
  error?: string;
  code?: string;
  currentTurn?: string;
}

export interface PokerClientCallbacks {
  onSnapshot(snap: SnapshotMessage): void;
  onEvent(ev: SpaceEventMessage): void;
  onHostContext(ctx: SpaceWebViewHostContext): void;
  onChipDrag(frame: ChipDragFrame): void;
}

/**
 * Thin, rock-solid SpaceBridge + SpaceModelShare client for the Maka WebView runtime.
 * Supports request/response action correlation, 60Hz binary chip-drag datagrams, and all 6 modelShare RPCs.
 */
export class PokerSpaceClient {
  private readonly bridge: GlobalSpaceWebViewBridge | null;
  private readonly pending = new Map<string, (res: ActionResultMessage) => void>();
  private reqSeq = 0;
  private lastTurn: string | undefined;
  private lastDatagramAt = 0;
  private unsubMsg: (() => void) | null = null;
  private unsubBin: (() => void) | null = null;

  constructor(callbacks: PokerClientCallbacks, injectedBridge?: GlobalSpaceWebViewBridge | null) {
    const resolved =
      injectedBridge !== undefined
        ? injectedBridge
        : ((globalThis as unknown as { SpaceBridge?: GlobalSpaceWebViewBridge }).SpaceBridge ?? null);
    this.bridge = resolved;

    if (!resolved) return;

    if (resolved.hostContext) {
      callbacks.onHostContext({ ...resolved.hostContext });
    }

    this.unsubMsg = resolved.onMessage((raw) => {
      if (!raw || typeof raw !== 'object') return;
      const msg = raw as Record<string, unknown>;
      if (msg.type === 'snapshot') {
        const snap = msg as unknown as SnapshotMessage;
        this.lastTurn = snap.turn;
        callbacks.onSnapshot(snap);
        return;
      }
      if (msg.type === 'event') {
        callbacks.onEvent(msg as unknown as SpaceEventMessage);
        return;
      }
      if (msg.type === 'action_result') {
        const res = msg as unknown as ActionResultMessage;
        if (res.requestId && this.pending.has(res.requestId)) {
          const resolve = this.pending.get(res.requestId)!;
          this.pending.delete(res.requestId);
          resolve(res);
        }
        return;
      }
      if (msg.type === 'host_context') {
        callbacks.onHostContext({
          locale: typeof msg.locale === 'string' ? msg.locale : resolved.hostContext?.locale,
          theme: typeof msg.theme === 'string' ? msg.theme : resolved.hostContext?.theme,
        });
      }
    });

    this.unsubBin = resolved.onBinary((bytes) => {
      const frame = decodeChipDragDatagram(bytes);
      if (frame) callbacks.onChipDrag(frame);
    });

    if (typeof resolved.ready === 'function') {
      resolved.ready();
    } else {
      this.postRaw({ type: 'ready' });
    }
  }

  get hasBridge(): boolean {
    return this.bridge !== null;
  }

  get hasModelShare(): boolean {
    return Boolean(this.bridge?.modelShare && typeof this.bridge.modelShare.listShareableModels === 'function');
  }

  get modelShare(): SpaceModelShareClient | null {
    return this.bridge?.modelShare ?? null;
  }

  private postRaw(payload: unknown): void {
    if (!this.bridge) return;
    if (typeof this.bridge.send === 'function') {
      this.bridge.send(payload);
    } else if (typeof this.bridge.postMessage === 'function') {
      this.bridge.postMessage(payload);
    }
  }

  act(action: string, params: Record<string, unknown> = {}, turn?: string): Promise<ActionResultMessage> {
    if (!this.bridge) {
      return Promise.resolve({ type: 'action_result', ok: false, error: 'SpaceBridge unavailable' });
    }
    const requestId = `pk_${++this.reqSeq}`;
    const effectiveTurn = turn !== undefined ? turn : this.lastTurn;
    return new Promise<ActionResultMessage>((resolve) => {
      this.pending.set(requestId, resolve);
      this.postRaw({
        type: 'action',
        requestId,
        action,
        params,
        ...(effectiveTurn ? { turn: effectiveTurn } : {}),
      });
    });
  }

  sendChipDrag(frame: Omit<ChipDragFrame, 'version'> & { version?: number }): void {
    if (!this.bridge) return;
    const now = Date.now();
    // Cap drag frames to ~60Hz while always allowing the final drop (dragging=false) immediately.
    if (frame.dragging && now - this.lastDatagramAt < 16) return;
    this.lastDatagramAt = now;
    const bytes = encodeChipDragDatagram(frame);
    if (typeof this.bridge.sendBinary === 'function') {
      this.bridge.sendBinary(bytes);
    } else if (typeof this.bridge.postBinary === 'function') {
      this.bridge.postBinary(bytes);
    }
  }

  /** High-level Sponsor Token Prize flow: createInvite -> turn-free pledge_prize (auto-revokes on host failure). */
  async sponsorTokenPrize(input: {
    models: Array<{ connectionId: string; modelId: string; label: string }>;
    tokenLimit: number;
    label?: string;
  }): Promise<{ ok: boolean; shareId?: string; error?: string }> {
    const ms = this.modelShare;
    if (!ms) return { ok: false, error: 'model_share_unavailable' };
    const created = await ms.createInvite({
      models: input.models.map((m) => ({ connectionId: m.connectionId, modelId: m.modelId })),
      tokenLimit: input.tokenLimit,
      ...(input.label ? { label: input.label } : {}),
    });

    const hostModels: TokenPrizeModelRef[] = input.models.map((m) => ({
      connectionId: m.connectionId,
      modelId: m.modelId,
      label: m.label,
    }));
    const res = await this.act(
      'pledge_prize',
      {
        shareId: created.shareId,
        label: created.label || input.label || input.models.map((m) => m.label).join(' + '),
        models: hostModels,
        tokenLimit: created.tokenLimit ?? input.tokenLimit,
        inviteToken: created.inviteToken,
      },
      '',
    );
    if (!res.ok) {
      await ms.revokeShare({ shareId: created.shareId }).catch(() => undefined);
      return { ok: false, error: res.error || 'Failed to pledge prize' };
    }
    return { ok: true, shareId: created.shareId };
  }

  /** High-level Mid-Hand Escalate flow: updateShareLimit -> turn-free idempotent escalate_prize (converges even if showdown occurred concurrently). */
  async escalateTokenPrize(shareId: string, newTokenLimit: number): Promise<{ ok: boolean; error?: string }> {
    const ms = this.modelShare;
    if (!ms) return { ok: false, error: 'model_share_unavailable' };
    const updated = await ms.updateShareLimit({ shareId, tokenLimit: newTokenLimit });
    const appliedLimit = updated.tokenLimit ?? newTokenLimit;
    const res = await this.act('escalate_prize', { shareId, newTokenLimit: appliedLimit }, '');
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  }

  /** High-level Winner One-Click Claim flow: acceptInvite (reconciling already-redeemed retries) -> turn-free claim_prize (converges even if next hand started). */
  async claimWonPrizes(
    prizes: Array<{ shareId: string; inviteToken?: string }>,
  ): Promise<{ claimed: number; errors: string[] }> {
    const ms = this.modelShare;
    if (!ms) return { claimed: 0, errors: ['model_share_unavailable'] };
    let claimed = 0;
    const errors: string[] = [];
    for (const p of prizes) {
      if (!p.inviteToken) continue;
      let acceptedOrAlreadyRedeemed = false;
      try {
        await ms.acceptInvite({ inviteToken: p.inviteToken });
        acceptedOrAlreadyRedeemed = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // If a prior attempt already redeemed the invite on this Host before table ack arrived,
        // converge the table state so the prize never stays stuck in unlocked.
        if (msg.toLowerCase().includes('already redeemed') && !msg.toLowerCase().includes('another peer')) {
          acceptedOrAlreadyRedeemed = true;
        } else {
          errors.push(msg);
        }
      }
      if (!acceptedOrAlreadyRedeemed) continue;
      const hostRes = await this.act('claim_prize', { shareId: p.shareId }, '');
      if (hostRes.ok) claimed++;
      else errors.push(hostRes.error || `claim_prize failed for ${p.shareId}`);
    }
    return { claimed, errors };
  }

  /**
   * Two-phase Sponsor Revoke flow:
   * 1) Reserve 'revoking' on table (only legal between hands) so a concurrent start_hand + fold cannot unlock it.
   * 2) Execute modelShare.revokeShare({ shareId }) on Maka.
   * 3) Commit removal in any phase on success (or already revoked/not found), or abort back to 'pledged' on RPC error.
   */
  async revokeTokenPrize(shareId: string): Promise<{ ok: boolean; error?: string }> {
    const ms = this.modelShare;
    if (!ms) return { ok: false, error: 'model_share_unavailable' };
    const beginRes = await this.act('revoke_prize', { shareId, phase: 'begin' }, '');
    if (!beginRes.ok) {
      return { ok: false, error: beginRes.error };
    }
    try {
      await ms.revokeShare({ shareId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();
      if (!lower.includes('revoked') && !lower.includes('not found')) {
        await this.act('revoke_prize', { shareId, phase: 'abort' }, '');
        return { ok: false, error: msg };
      }
    }
    const commitRes = await this.act('revoke_prize', { shareId, phase: 'commit' }, '');
    return commitRes.ok ? { ok: true } : { ok: false, error: commitRes.error };
  }

  dispose(): void {
    this.unsubMsg?.();
    this.unsubBin?.();
    this.pending.clear();
  }
}
