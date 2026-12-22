import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import pokerSpace, { encodeChipDragDatagram, decodeChipDragDatagram } from '../dist/room.host.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function makeSeat(id, name, kind) {
  return { seatId: `s-${id}`, actorId: `a-${id}`, memberId: `m-${id}`, displayName: name, kind };
}

test('runs a 25-hand human + 3 AI agent simulation through SpaceHostRuntime & __makaHostCall', () => {
  assert.equal(pokerSpace.__makaSpace, true);
  const STARTING = 600;
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-sim',
    spaceId: 'poker',
    config: { seed: 20261222, startingStack: STARTING, smallBlind: 10, bigBlind: 20 },
  });
  const players = [
    makeSeat('human', 'M4n5ter', 'human'),
    makeSeat('ai1', 'AggressiveBot', 'agent'),
    makeSeat('ai2', 'TightBot', 'agent'),
    makeSeat('ai3', 'CallingStation', 'agent'),
  ];

  for (const p of players) {
    runtime.join(p);
    assert.equal(runtime.act(p.seatId, { action: 'sit_down' }).reply.ok, true);
  }

  let expectedTotalChips = STARTING * players.length;
  const dealerHistory = [];

  for (let hand = 1; hand <= 25; hand++) {
    const preView = runtime.observe(players[0].seatId).view;
    for (let i = 0; i < players.length; i++) {
      if (preView.seats[i].stack === 0) {
        const rb = runtime.act(players[i].seatId, { action: 'rebuy' });
        assert.equal(rb.reply.ok, true);
        expectedTotalChips += STARTING;
      }
    }

    const startRes = runtime.act(players[0].seatId, { action: 'start_hand' });
    assert.equal(startRes.reply.ok, true, `Hand ${hand} failed to start: ${startRes.reply.error}`);
    assert.ok(startRes.wake.length > 0, 'Agent wakeupOn should trigger on hand_started / turn_changed');

    const startedView = runtime.observe(players[0].seatId).view;
    dealerHistory.push(startedView.dealerSeatIdx);

    let safetySteps = 0;
    while (runtime.observe(players[0].seatId).view.phase !== 'showdown') {
      safetySteps++;
      assert.ok(safetySteps < 200, `Hand ${hand} exceeded 200 steps`);

      const actorIdx = runtime.observe(players[0].seatId).view.actingSeatIdx;
      assert.notEqual(actorIdx, null);
      const actor = players[actorIdx];
      const snap = runtime.observe(actor.seatId);
      const actions = new Map(snap.legalActions.map((a) => [a.action, a]));
      assert.ok(actions.size > 0);

      let res;
      const roll = (hand * 31 + safetySteps * 17 + actorIdx * 7) % 10;
      if (actorIdx === 1 && actions.has('raise') && roll < 3) {
        const minR = actions.get('raise').constraints.minRaise;
        const maxR = actions.get('raise').constraints.maxRaise;
        const target = roll === 0 ? maxR : Math.min(maxR, minR + 20);
        res = runtime.act(actor.seatId, { action: 'raise', params: { amount: target }, turn: snap.turn });
      } else if (actorIdx === 2 && actions.has('fold') && snap.view.toCall >= 80 && roll < 4) {
        res = runtime.act(actor.seatId, { action: 'fold', turn: snap.turn });
      } else if (actions.has('check')) {
        res = runtime.act(actor.seatId, { action: 'check', turn: snap.turn });
      } else if (actions.has('call')) {
        res = runtime.act(actor.seatId, { action: 'call', turn: snap.turn });
      } else if (actions.has('all_in')) {
        res = runtime.act(actor.seatId, { action: 'all_in', turn: snap.turn });
      } else {
        res = runtime.act(actor.seatId, { action: 'fold', turn: snap.turn });
      }
      assert.equal(res.reply.ok, true, `Hand ${hand} step ${safetySteps} failed: ${res.reply.error}`);
    }

    const endView = runtime.observe(players[0].seatId).view;
    const actualTotal = endView.seats.reduce((sum, s) => sum + (s ? s.stack : 0), 0);
    assert.equal(actualTotal, expectedTotalChips, `Chip conservation broken after hand ${hand}`);
    assert.ok(endView.lastResult && endView.lastResult.winners.length >= 1);
  }

  assert.deepEqual(dealerHistory.slice(0, 5), [0, 1, 2, 3, 0]);

  // Also verify __makaHostCall wire adapter round-trip.
  const initMeta = pokerSpace.__makaHostCall('init', { roomId: 'r-wire', spaceId: 'poker', config: { seed: 3 } });
  assert.equal(initMeta.ok, true);
  assert.equal(initMeta.hasDatagram, true);
  const joinEnv = pokerSpace.__makaHostCall('join', { seat: players[0] });
  assert.ok(joinEnv.snapshots[players[0].seatId]);
});

test('verifies manifest, Rust-compatible content_digest in plugin.maka-plugin, and canvas draw(cx, size)', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'maka.extension.json'), 'utf8'));
  assert.equal(manifest.id, 'm4n5ter.room-poker');
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.roomSpaces.length, 1);
  assert.equal(manifest.roomSpaces[0].id, 'poker');
  assert.equal(manifest.roomSpaces[0].hostEntry, 'dist/room.host.js');
  assert.equal(manifest.roomSpaces[0].uiEntry, 'dist/room.ui.js');
  assert.deepEqual(manifest.roomSpaces[0].defaultCompanionSpaces, ['maka.room.chat']);
  assert.deepEqual(manifest.roomSpaces[0].capabilities, ['reliable', 'datagram']);

  const bundlePath = path.join(ROOT, 'dist', 'plugin.maka-plugin');
  assert.ok(fs.existsSync(bundlePath), 'dist/plugin.maka-plugin must exist');
  const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
  assert.equal(bundle.schemaVersion, 1);
  assert.match(bundle.digest, /^sha256-[0-9a-f]{64}$/);
  assert.deepEqual(
    bundle.files.map((f) => f.path),
    ['dist/room.host.js', 'dist/room.ui.js', 'maka.extension.json', 'skills/texas-holdem/SKILL.md'],
  );

  // Independent re-implementation of platform/packages/src/lib.rs content_digest()
  // (JS UTF-16 code-unit sort + u64_be(pathLen) || path || u64_be(contentLen) || content).
  const sorted = [...bundle.files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const hash = crypto.createHash('sha256');
  const len = Buffer.alloc(8);
  for (const f of sorted) {
    const p = Buffer.from(f.path, 'utf8');
    const c = Buffer.from(f.content, 'base64');
    len.writeBigUInt64BE(BigInt(p.length));
    hash.update(len);
    hash.update(p);
    len.writeBigUInt64BE(BigInt(c.length));
    hash.update(len);
    hash.update(c);
  }
  assert.equal(bundle.digest, `sha256-${hash.digest('hex')}`);

  // Verify drawPokerTable matches real NSH Canvas draw(cx, size) signature.
  const { drawPokerTable } = await import('../src/ui/table-canvas.ts');
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-draw',
    spaceId: 'poker',
    config: { seed: 9, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const p0 = makeSeat('p0', 'M4n5ter', 'human');
  const p1 = makeSeat('p1', 'Claude', 'agent');
  runtime.join(p0);
  runtime.join(p1);
  runtime.act(p0.seatId, { action: 'sit_down' });
  runtime.act(p1.seatId, { action: 'sit_down' });
  runtime.act(p0.seatId, { action: 'start_hand' });
  const snap = runtime.observe(p0.seatId);

  const calls = [];
  const fakeCtx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    font: '', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0,
    save() { calls.push('save'); }, restore() { calls.push('restore'); },
    clearRect() { calls.push('clearRect'); }, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
    rect() {}, fill() { calls.push('fill'); }, stroke() { calls.push('stroke'); },
    fillRect() { calls.push('fillRect'); }, strokeRect() {},
    fillText(t) { calls.push(`text:${t}`); },
    setLineDash() {}, createRadialGradient() { return { addColorStop() {} }; },
  };

  const ghost = decodeChipDragDatagram(
    encodeChipDragDatagram({ seatIdx: 1, x: 0.48, y: 0.52, amount: 180, dragging: true }),
  );
  drawPokerTable(fakeCtx, { width: 960, height: 560 }, {
    view: snap.view,
    ghostDrags: [{ ...ghost, updatedAt: Date.now() }],
    pulsePhase: 1.2,
    watermark: '无限制德州扑克',
  });

  assert.ok(calls.includes('clearRect'));
  assert.ok(calls.includes('text:无限制德州扑克  ·  10/20'));
  assert.ok(calls.includes('text:$30'));
  assert.ok(calls.includes('text:$180'));
});
