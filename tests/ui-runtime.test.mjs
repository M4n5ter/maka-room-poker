import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import pokerSpace, { decodeChipDragDatagram } from '../dist/room.host.js';
import { PokerSpaceClient } from '../src/web/bridge.ts';
import { PokerRagdollWorld } from '../src/web/ragdoll.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/** Creates a faithful in-memory window.SpaceBridge + 6-method modelShare mock connected directly to SpaceHostRuntime. */
function createWiredSpaceBridgeHarness(runtime, seatRef, modelShareState) {
  const msgListeners = new Set();
  const binListeners = new Set();
  const modelShareCalls = [];

  const deliverEnvelope = (env) => {
    const snap = env.snapshots?.get(seatRef.seatId);
    if (snap) {
      for (const fn of msgListeners) fn(snap);
    }
    const evs = env.events?.get(seatRef.seatId);
    if (evs) {
      for (const ev of evs) {
        for (const fn of msgListeners) fn(ev);
      }
    }
  };

  const bridge = {
    hostContext: {
      locale: 'zh-CN',
      theme: 'dark',
      spaceId: 'poker',
      roomId: runtime.roomId,
      runtime: 'webview',
      isCommunity: true,
    },
    modelShare: {
      async listShareableModels() {
        modelShareCalls.push(['listShareableModels']);
        return {
          connections: [
            {
              connectionId: 'conn-local-ds',
              connectionName: 'Local DeepSeek',
              models: [
                { id: 'deepseek-r1', label: 'DeepSeek-R1' },
                { id: 'deepseek-v3', label: 'DeepSeek-V3' },
              ],
            },
          ],
          externalAgents: [],
        };
      },
      async createInvite(input) {
        modelShareCalls.push(['createInvite', input]);
        const shareId = `share_${++modelShareState.seq}`;
        const inviteToken = `maka_inv_E2E_${shareId}_SECRET`;
        const record = {
          shareId,
          label: input.label || 'DeepSeek-R1',
          tokenLimit: input.tokenLimit ?? null,
          tokensUsed: 0,
          expiresAtMs: input.expiresAtMs ?? null,
          status: 'active',
          inviteToken,
          redeemed: false,
        };
        modelShareState.shares.set(shareId, record);
        return { ...record };
      },
      async updateShareLimit(input) {
        modelShareCalls.push(['updateShareLimit', input]);
        const rec = modelShareState.shares.get(input.shareId);
        if (!rec) throw new Error('share not found');
        rec.tokenLimit = input.tokenLimit ?? rec.tokenLimit;
        return {
          shareId: rec.shareId,
          label: rec.label,
          tokenLimit: rec.tokenLimit,
          tokensUsed: rec.tokensUsed,
          expiresAtMs: rec.expiresAtMs,
          status: rec.status,
        };
      },
      async acceptInvite(input) {
        modelShareCalls.push(['acceptInvite', input]);
        const rec = Array.from(modelShareState.shares.values()).find((r) => r.inviteToken === input.inviteToken);
        if (!rec) throw new Error('invalid invite token');
        if (rec.redeemed) throw new Error('share already redeemed');
        if (rec.status === 'revoked') throw new Error('model share has been revoked');
        rec.redeemed = true;
        return {
          sourceId: `src_${rec.shareId}`,
          shareId: rec.shareId,
          label: rec.label,
          providerName: 'Local DeepSeek',
          connectionStatus: 'connected',
          tokenLimit: rec.tokenLimit,
          tokensUsed: 0,
          expiresAtMs: rec.expiresAtMs,
          status: rec.status,
        };
      },
      async listShares() {
        modelShareCalls.push(['listShares']);
        return { shares: Array.from(modelShareState.shares.values()), sources: [] };
      },
      async revokeShare(input) {
        modelShareCalls.push(['revokeShare', input]);
        const rec = modelShareState.shares.get(input.shareId);
        if (!rec) return { revoked: false };
        rec.status = 'revoked';
        return { revoked: true };
      },
    },
    ready() {
      const env = runtime.join(seatRef);
      deliverEnvelope(env);
    },
    send(payload) {
      if (payload?.type === 'action') {
        const res = runtime.act(seatRef.seatId, {
          requestId: payload.requestId,
          action: payload.action,
          params: payload.params,
          turn: payload.turn,
        });
        for (const fn of msgListeners) fn(res.reply);
        for (const peer of modelShareState.peers) {
          peer.deliverEnvelope(res);
        }
      }
    },
    postMessage(payload) {
      this.send(payload);
    },
    sendBinary(bytes) {
      const packets = runtime.datagram(seatRef.seatId, new Uint8Array(bytes));
      for (const pkt of packets) {
        for (const peer of modelShareState.peers) {
          if (pkt.recipients === 'all' || pkt.recipients.includes(peer.seatRef.seatId)) {
            peer.deliverBinary(pkt.bytes);
          }
        }
      }
    },
    postBinary(bytes) {
      this.sendBinary(bytes);
    },
    onMessage(cb) {
      msgListeners.add(cb);
      return () => msgListeners.delete(cb);
    },
    onBinary(cb) {
      binListeners.add(cb);
      return () => binListeners.delete(cb);
    },
  };

  const peer = {
    seatRef,
    deliverEnvelope,
    deliverBinary(bytes) {
      for (const fn of binListeners) fn(bytes);
    },
  };
  modelShareState.peers.push(peer);

  return { bridge, modelShareCalls };
}

test('WebView SpaceBridge + 6-method modelShare end-to-end flow: sponsor -> mid-hand escalate -> showdown winner claim -> revoke -> 60Hz datagram', async () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-webview-e2e',
    spaceId: 'poker',
    config: { seed: 2026, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });

  const shared = { seq: 0, shares: new Map(), peers: [] };
  const s0 = { seatId: 's0', actorId: 'a0', memberId: 'm0', displayName: 'M4n5ter', kind: 'human' };
  const s1 = { seatId: 's1', actorId: 'a1', memberId: 'm1', displayName: 'DeepSeek-Pro', kind: 'agent' };

  const h0 = createWiredSpaceBridgeHarness(runtime, s0, shared);
  const h1 = createWiredSpaceBridgeHarness(runtime, s1, shared);

  let snap0 = null;
  let snap1 = null;
  const events1 = [];
  const drags1 = [];

  const client0 = new PokerSpaceClient(
    {
      onSnapshot: (s) => { snap0 = s; },
      onEvent: () => {},
      onHostContext: () => {},
      onChipDrag: () => {},
    },
    h0.bridge,
  );
  const client1 = new PokerSpaceClient(
    {
      onSnapshot: (s) => { snap1 = s; },
      onEvent: (e) => { events1.push(e); },
      onHostContext: () => {},
      onChipDrag: (f) => { drags1.push(f); },
    },
    h1.bridge,
  );

  try {
    assert.ok(snap0 && snap1);
    assert.equal(client0.hasModelShare, true);

    // 1. Both sit down via SpaceBridge
    assert.equal((await client0.act('sit_down')).ok, true);
    assert.equal((await client1.act('sit_down')).ok, true);

    // 2. Discover shareable models & sponsor 50M DeepSeek-R1 tokens into prize pool
    const models = await client0.modelShare.listShareableModels();
    assert.equal(models.connections[0].models[0].id, 'deepseek-r1');

    const sponsorRes = await client0.sponsorTokenPrize({
      models: [{ connectionId: 'conn-local-ds', modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
      tokenLimit: 50_000_000,
      label: 'DeepSeek-R1 Pot',
    });
    assert.equal(sponsorRes.ok, true);
    assert.equal(snap1.view.prizePool.totalPledgedTokens, 50_000_000);
    assert.equal(snap1.view.prizePool.prizes[0].inviteToken, undefined);

    // 3. Deal hand & test 60Hz binary chip drag datagram over SpaceBridge
    assert.equal((await client0.act('start_hand')).ok, true);
    client0.sendChipDrag({ seatIdx: 0, x: 0.45, y: 0.55, amount: 240, dragging: true });
    assert.equal(drags1.length, 1);
    assert.equal(drags1[0].amount, 240);

    // 4. Mid-hand escalate: 50M -> 100M via updateShareLimit + escalate_prize!
    const escRes = await client0.escalateTokenPrize(sponsorRes.shareId, 100_000_000);
    assert.equal(escRes.ok, true);
    assert.equal(snap1.view.prizePool.totalPledgedTokens, 100_000_000);
    assert.equal(shared.shares.get(sponsorRes.shareId).tokenLimit, 100_000_000);
    assert.ok(events1.some((e) => e.kind === 'prize_escalated'));

    // 5. Ensure non-sponsor (client1) wins so sponsor doesn't self-win; also advance turn before claim to verify zero drift!
    if (snap0.view.actingSeatIdx === 1) {
      assert.equal((await client1.act('call')).ok, true);
    }
    assert.equal((await client0.act('fold')).ok, true);

    assert.equal(snap1.view.prizePool.claimablePrizes.length, 1);
    assert.equal(snap0.view.prizePool.claimablePrizes.length, 0);
    assert.ok(snap1.view.prizePool.claimablePrizes[0].inviteToken);

    // Simulate already-redeemed retry convergence: acceptInvite first succeeds, claim_prize converges cleanly!
    const claimRes = await client1.claimWonPrizes(snap1.view.prizePool.claimablePrizes);
    assert.equal(claimRes.claimed, 1);
    assert.equal(claimRes.errors.length, 0);
    assert.equal(shared.shares.get(sponsorRes.shareId).redeemed, true);

    // 6. Pledge another prize and verify revokeShare RPC failure keeps table prize intact (pledged)!
    const s2 = await client0.sponsorTokenPrize({
      models: [{ connectionId: 'conn-local-ds', modelId: 'deepseek-v3', label: 'DeepSeek-V3' }],
      tokenLimit: 10_000_000,
    });
    assert.equal(s2.ok, true);

    const origRevoke = h0.bridge.modelShare.revokeShare;
    h0.bridge.modelShare.revokeShare = async () => {
      throw new Error('network_timeout');
    };
    const failedRev = await client0.revokeTokenPrize(s2.shareId);
    assert.equal(failedRev.ok, false);
    assert.equal(snap0.view.prizePool.totalPledgedTokens, 10_000_000, 'Table must retain pledged prize when revokeShare RPC fails');

    // Retry while simulating concurrent start_hand + instant fold DURING async revokeShare RPC!
    h0.bridge.modelShare.revokeShare = async (input) => {
      // Hand starts and settles while revokeShare RPC is in flight
      assert.equal((await client0.act('start_hand')).ok, true);
      const actCli = snap0.view.actingSeatIdx === 0 ? client0 : client1;
      assert.equal((await actCli.act('fold')).ok, true);
      // Neither player unlocked the revoking share!
      assert.equal(snap0.view.prizePool.claimablePrizes.length, 0);
      assert.equal(snap1.view.prizePool.claimablePrizes.length, 0);
      return origRevoke(input);
    };
    const revRes = await client0.revokeTokenPrize(s2.shareId);
    assert.equal(revRes.ok, true);
    assert.equal(shared.shares.get(s2.shareId).status, 'revoked');
    assert.equal(snap0.view.prizePool.totalPledgedTokens, 0);
  } finally {
    client0.dispose();
    client1.dispose();
  }
});

test('2.5D ragdoll clay dealer physics animates deal, freakout hat-pop + golden Token rain, fold sigh, and showdown sweep', () => {
  const world = new PokerRagdollWorld();
  const basePose = world.getDealerPose();

  // Trigger Token Rain freakout -> visor launches upward & golden Token bricks rain down!
  world.triggerFreakout('GOLD TOKEN RAIN!!', 6, 0);
  assert.equal(world.mood, 'freakout');
  assert.ok(world.tokenBricks.length >= 6);
  assert.ok(world.cameraShake > 0.5);

  let maxVisorY = basePose.visorPos[1];
  for (let i = 0; i < 60; i++) {
    world.step(1 / 60, [0, 0, 2], [{ seatIdx: 0, isActing: true, folded: false, allIn: true }]);
    const pose = world.getDealerPose();
    if (pose.visorPos[1] > maxVisorY) maxVisorY = pose.visorPos[1];
  }
  assert.ok(maxVisorY > basePose.visorPos[1] + 0.5, 'Dealer emerald visor cap must visibly pop into mid-air');

  // Verify bricks settle onto the table felt
  for (let i = 0; i < 120; i++) {
    world.step(1 / 60, null, []);
  }
  assert.ok(world.tokenBricks.every((b) => b.y >= 0.1 && b.y <= 0.35), 'Golden Token bricks should land on table felt');

  // Trigger showdown sweep -> bricks sweep toward winner
  world.triggerShowdownSweep([0, 0, 3.5], [0], 'Victory wiggle!');
  assert.equal(world.mood, 'showdown_sweep');
  for (let i = 0; i < 90; i++) {
    world.step(1 / 60, null, [{ seatIdx: 0, isActing: false, folded: false, allIn: false }]);
  }
  assert.equal(world.tokenBricks.length, 0, 'Golden Token bricks sweep cleanly to the winning seat');

  // Important #6: verify hand_started + preflop snapshot deduplicate deal animation (4 flying cards for 2 players, not 8)
  const w2 = new PokerRagdollWorld();
  const targets = [
    { seatIdx: 0, cardPos: [0, 0.05, 2], cards: ['Ah', 'Kd'] },
    { seatIdx: 1, cardPos: [0, 0.05, -1], cards: [null, null] },
  ];
  w2.triggerDeal(targets, 'Deal!', 'Oops!');
  assert.equal(w2.flyingCards.length, 4, 'Two-player opening deal should spawn exactly 4 flying cards');

  // Important #3: all-in auto-runout jumping 0 -> 5 community cards deals exact 5 cards (never 8)
  const w3 = new PokerRagdollWorld();
  w3.triggerStreetDeal(['As', 'Ks', 'Qs', 'Js', 'Ts'], 0);
  assert.equal(w3.flyingCards.length, 5, 'All-in auto-runout should spawn exactly 5 community flying cards');

  // Verify compiled web/index.html parses cleanly in V8 with zero syntax errors
  const html = fs.readFileSync(path.join(ROOT, 'web', 'index.html'), 'utf8');
  const scriptMatch = /<script>([\s\S]*?)<\/script>/.exec(html);
  assert.ok(scriptMatch, 'web/index.html must contain bundled inline script');
  new vm.Script(scriptMatch[1], { filename: 'web/index.html' });
  assert.equal(/https?:\/\//i.test(html), false, 'web/index.html must be 100% offline');
});
