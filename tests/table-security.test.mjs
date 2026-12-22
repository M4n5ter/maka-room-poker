import assert from 'node:assert/strict';
import test from 'node:test';
import pokerSpace from '../dist/room.host.js';

function makeSeat(id, name, kind = 'human') {
  return { seatId: `seat-${id}`, actorId: `actor-${id}`, memberId: `member-${id}`, displayName: name, kind };
}

test('projectForSeat via SpaceHostRuntime never leaks opponent hole cards or deck in serialized JSON', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-sec',
    spaceId: 'poker',
    config: { seed: 42, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const players = [
    makeSeat('p0', 'M4n5ter', 'human'),
    makeSeat('p1', 'Claude', 'agent'),
    makeSeat('p2', 'Gemini', 'agent'),
    makeSeat('p3', 'GPT', 'agent'),
  ];
  const spectator = makeSeat('spec', 'Spectator', 'human');

  for (const p of players) {
    runtime.join(p);
    assert.equal(runtime.act(p.seatId, { action: 'sit_down' }).reply.ok, true);
  }
  runtime.join(spectator);
  assert.equal(runtime.act(players[0].seatId, { action: 'start_hand' }).reply.ok, true);

  const holeBySeat = players.map((p) => runtime.observe(p.seatId).view.myHoleCards);
  for (const cards of holeBySeat) {
    assert.equal(cards.length, 2);
  }

  for (let i = 0; i < players.length; i++) {
    const snap = runtime.observe(players[i].seatId);
    const serialized = JSON.stringify(snap);
    assert.equal(serialized.includes('"deck"'), false, 'deck must never appear in snapshot');
    assert.deepEqual(snap.view.myHoleCards, holeBySeat[i]);

    for (let j = 0; j < players.length; j++) {
      if (i === j) continue;
      for (const secretCard of holeBySeat[j]) {
        assert.equal(
          serialized.includes(`"${secretCard}"`),
          false,
          `Seat ${i} leaked seat ${j}'s hole card ${secretCard}`,
        );
      }
      assert.equal(snap.view.seats[j].holeCards, null);
      assert.equal(snap.view.seats[j].cardCount, 2);
    }
  }

  const specJson = JSON.stringify(runtime.observe(spectator.seatId));
  for (const cards of holeBySeat) {
    for (const secretCard of cards) {
      assert.equal(specJson.includes(`"${secretCard}"`), false, `Spectator leaked ${secretCard}`);
    }
  }

  // Fold-win must also never reveal the winner's hole cards.
  while (runtime.observe(players[0].seatId).view.phase !== 'showdown') {
    const actorIdx = runtime.observe(players[0].seatId).view.actingSeatIdx;
    const p = players[actorIdx];
    const snap = runtime.observe(p.seatId);
    assert.equal(runtime.act(p.seatId, { action: 'fold', turn: snap.turn }).reply.ok, true);
  }
  const endSnap = runtime.observe(players[0].seatId);
  assert.equal(endSnap.view.lastResult.endedByFold, true);
  const winnerIdx = endSnap.view.lastResult.winners[0].seatIdx;
  const loserIdx = (winnerIdx + 1) % players.length;
  const loserJson = JSON.stringify(runtime.observe(players[loserIdx].seatId));
  for (const winnerCard of holeBySeat[winnerIdx]) {
    assert.equal(loserJson.includes(`"${winnerCard}"`), false, 'Fold win leaked winner hole card');
  }
});

test('SpaceHostRuntime rejects stale turns, out-of-turn actors, and illegal bets', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-turn',
    spaceId: 'poker',
    config: { seed: 7, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const p0 = makeSeat('p0', 'Alice', 'human');
  const p1 = makeSeat('p1', 'Bot', 'agent');
  runtime.join(p0);
  runtime.join(p1);
  runtime.act(p0.seatId, { action: 'sit_down' });
  runtime.act(p1.seatId, { action: 'sit_down' });
  runtime.act(p0.seatId, { action: 'start_hand' });

  const actingIdx = runtime.observe(p0.seatId).view.actingSeatIdx;
  const actor = actingIdx === 0 ? p0 : p1;
  const waiting = actingIdx === 0 ? p1 : p0;
  const snap = runtime.observe(actor.seatId);

  const staleRes = runtime.act(actor.seatId, { action: 'call', turn: 'h0-s999' });
  assert.equal(staleRes.reply.ok, false);
  assert.equal(staleRes.reply.code, 'stale_turn');

  const wrongSeatRes = runtime.act(waiting.seatId, { action: 'fold', turn: snap.turn });
  assert.equal(wrongSeatRes.reply.ok, false);
  assert.equal(wrongSeatRes.reply.code, 'illegal_action');

  const badCheck = runtime.act(actor.seatId, { action: 'check', turn: snap.turn });
  assert.equal(badCheck.reply.ok, false);

  const badRaise = runtime.act(actor.seatId, { action: 'raise', params: { amount: 30 }, turn: snap.turn });
  assert.equal(badRaise.reply.ok, false);

  const goodCall = runtime.act(actor.seatId, { action: 'call', turn: snap.turn });
  assert.equal(goodCall.reply.ok, true);

  const replay = runtime.act(waiting.seatId, { action: 'check', turn: snap.turn });
  assert.equal(replay.reply.ok, false);
  assert.equal(replay.reply.code, 'stale_turn');
});

test('non-acting player standing up mid-hand triggers automatic runout without trapping the remaining player', () => {
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 31, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  const p0 = makeSeat('p0', 'P0', 'human');
  const p1 = makeSeat('p1', 'P1', 'agent');
  const p2 = makeSeat('p2', 'P2', 'agent');
  def.actions.sit_down.handle(state, p0, { seatIdx: 0 });
  def.actions.sit_down.handle(state, p1, { seatIdx: 1 });
  def.actions.sit_down.handle(state, p2, { seatIdx: 2 });

  // Give P0 a short stack (100) so P0 goes all-in preflop while P1 and P2 call to see the flop.
  state.seats[0].stack = 100;
  def.actions.start_hand.handle(state, p0, {});
  assert.equal(def.actions.all_in.handle(state, p0, {}).ok, true);
  assert.equal(def.actions.call.handle(state, p1, {}).ok, true);
  assert.equal(def.actions.call.handle(state, p2, {}).ok, true);

  // Flop dealt: P0 is all-in, P1 acts first, P2 is NOT currently acting.
  assert.equal(state.phase, 'flop');
  assert.equal(state.actingSeatIdx, 1);

  const totalBefore = state.seats.reduce((sum, s) => sum + (s ? s.stack + s.totalContributed : 0), 0);
  const p2CashOut = state.seats[2].stack;

  // Non-acting P2 stands up -> only P0 (all-in) and P1 (already matched 0) remain -> must auto-runout to showdown!
  const standRes = def.actions.stand_up.handle(state, p2, {});
  assert.equal(standRes.ok, true);
  assert.equal(state.phase, 'showdown');
  assert.equal(state.communityCards.length, 5);
  assert.equal(state.actingSeatIdx, null);
  assert.equal(standRes.events.some((e) => e.kind === 'seat_left' && e.payload.cashedOutStack === p2CashOut), true);

  const totalAfter = state.seats.reduce((sum, s) => sum + (s ? s.stack : 0), 0);
  assert.equal(totalAfter + p2CashOut, totalBefore);
});

test('consecutive short all-ins reopen raising once cumulative increase reaches a full raise', () => {
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 123, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  const p0 = makeSeat('p0', 'P0', 'human');
  const p1 = makeSeat('p1', 'P1', 'agent');
  const p2 = makeSeat('p2', 'P2', 'agent');
  const p3 = makeSeat('p3', 'P3', 'agent');
  def.actions.sit_down.handle(state, p0, { seatIdx: 0 });
  def.actions.sit_down.handle(state, p1, { seatIdx: 1 });
  def.actions.sit_down.handle(state, p2, { seatIdx: 2 });
  def.actions.sit_down.handle(state, p3, { seatIdx: 3 });

  // Seat 0=Dealer, Seat 1=SB(10), Seat 2=BB(20), Seat 3=UTG acts first.
  // Give P0 stack 80 (+20 short over 60) and P1 stack 100 (+20 more -> cumulative +40 = full raise!).
  state.seats[0].stack = 80;
  state.seats[1].stack = 100;
  def.actions.start_hand.handle(state, p0, {});

  assert.equal(state.actingSeatIdx, 3);
  assert.equal(def.actions.raise.handle(state, p3, { amount: 60 }).ok, true); // Full raise (+40)
  assert.equal(state.actingSeatIdx, 0);
  assert.equal(def.actions.all_in.handle(state, p0, {}).ok, true); // Short all-in to 80 (+20 < 40)
  assert.equal(state.actingSeatIdx, 1);
  assert.equal(def.actions.all_in.handle(state, p1, {}).ok, true); // Second short all-in to 100 (cumulative +40 >= 40 -> REOPENS!)
  assert.equal(state.actingSeatIdx, 2);
  assert.equal(def.actions.call.handle(state, p2, {}).ok, true);

  // Action returns to P3: raising MUST be reopened now!
  assert.equal(state.actingSeatIdx, 3);
  const p3Proj = def.projectForSeat(state, p3);
  assert.equal(p3Proj.legalActions.some((a) => a.action === 'raise'), true);
  assert.equal(def.actions.raise.handle(state, p3, { amount: 200 }).ok, true);
});

test('3+ player hand with short all-in BB keeps currentBet at full bigBlind and blocks stand_up -> sit_down stack reset', () => {
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 55, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  const p0 = makeSeat('p0', 'P0', 'human');
  const p1 = makeSeat('p1', 'P1', 'agent');
  const p2 = makeSeat('p2', 'P2', 'agent');
  def.actions.sit_down.handle(state, p0, { seatIdx: 0 });
  def.actions.sit_down.handle(state, p1, { seatIdx: 1 });
  def.actions.sit_down.handle(state, p2, { seatIdx: 2 });

  // Seat 2 is BB with only 5 chips (< 20 bigBlind).
  state.seats[2].stack = 5;
  def.actions.start_hand.handle(state, p0, {});

  // Seat 0 (UTG) must still face full bigBlind (20), not half-blind 10.
  assert.equal(state.currentBet, 20);
  assert.equal(state.actingSeatIdx, 0);
  assert.equal(def.projectForSeat(state, p0).view.toCall, 20);

  // Verify stand_up -> sit_down preserves departed stack (including 0) so players cannot bypass rebuy.
  const p3 = makeSeat('p3', 'ZeroStack', 'human');
  def.actions.sit_down.handle(state, p3, { seatIdx: 3 });
  state.seats[3].stack = 0;
  const leftRes = def.actions.stand_up.handle(state, p3, {});
  assert.equal(leftRes.ok, true);
  assert.equal(leftRes.events[0].payload.cashedOutStack, 0);

  const reSitRes = def.actions.sit_down.handle(state, p3, { seatIdx: 3 });
  assert.equal(reSitRes.ok, true);
  assert.equal(state.seats[3].stack, 0, 'stand_up -> sit_down must not reset 0 stack without rebuy');
});

test('contested showdown reveals only live showdown hands and keeps folded hands private', () => {
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 77, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  const p0 = makeSeat('p0', 'P0', 'human');
  const p1 = makeSeat('p1', 'P1', 'agent');
  const p2 = makeSeat('p2', 'P2', 'agent');
  const spec = makeSeat('spec', 'Spec', 'human');

  def.actions.sit_down.handle(state, p0, { seatIdx: 0 });
  def.actions.sit_down.handle(state, p1, { seatIdx: 1 });
  def.actions.sit_down.handle(state, p2, { seatIdx: 2 });
  def.actions.start_hand.handle(state, p0, {});

  assert.equal(state.actingSeatIdx, 0);
  assert.equal(def.actions.fold.handle(state, p0, {}).ok, true);

  const players = [p0, p1, p2];
  while (state.phase !== 'showdown') {
    const idx = state.actingSeatIdx;
    const proj = def.projectForSeat(state, players[idx]);
    const act = proj.legalActions.some((a) => a.action === 'check') ? 'check' : 'call';
    assert.equal(def.actions[act].handle(state, players[idx], { turn: proj.turn }).ok, true);
  }

  assert.equal(state.lastResult.endedByFold, false);
  assert.deepEqual(state.lastResult.revealedSeats, [1, 2]);

  const specProj = def.projectForSeat(state, spec);
  const specJson = JSON.stringify(specProj);
  assert.deepEqual(specProj.view.seats[1].holeCards, state.seats[1].holeCards);
  assert.deepEqual(specProj.view.seats[2].holeCards, state.seats[2].holeCards);
  assert.equal(specProj.view.seats[0].holeCards, null);
  for (const foldedCard of state.seats[0].holeCards) {
    assert.equal(specJson.includes(`"${foldedCard}"`), false, `Folded card ${foldedCard} leaked at showdown`);
  }
});

test('heads-up follows strict button=SB preflop-first and BB postflop-first order', () => {
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 99, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  const p0 = makeSeat('p0', 'Human', 'human');
  const p1 = makeSeat('p1', 'Agent', 'agent');
  def.actions.sit_down.handle(state, p0, { seatIdx: 0 });
  def.actions.sit_down.handle(state, p1, { seatIdx: 1 });
  def.actions.start_hand.handle(state, p0, {});

  assert.equal(state.dealerSeatIdx, 0);
  assert.equal(state.smallBlindSeatIdx, 0);
  assert.equal(state.bigBlindSeatIdx, 1);
  assert.equal(state.actingSeatIdx, 0);

  assert.equal(def.actions.call.handle(state, p0, {}).ok, true);
  assert.equal(state.actingSeatIdx, 1);
  assert.equal(def.actions.check.handle(state, p1, {}).ok, true);

  assert.equal(state.phase, 'flop');
  assert.equal(state.actingSeatIdx, 1);
  assert.equal(def.actions.fold.handle(state, p1, {}).ok, true);
  assert.equal(state.phase, 'showdown');

  assert.equal(def.actions.start_hand.handle(state, p0, {}).ok, true);
  assert.equal(state.dealerSeatIdx, 1);
  assert.equal(state.smallBlindSeatIdx, 1);
  assert.equal(state.bigBlindSeatIdx, 0);
  assert.equal(state.actingSeatIdx, 1);
});
