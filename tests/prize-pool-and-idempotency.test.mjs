import assert from 'node:assert/strict';
import test from 'node:test';
import pokerSpace from '../dist/room.host.js';

function makeSeat(id, name, kind = 'human') {
  return { seatId: `s-${id}`, actorId: `a-${id}`, memberId: `m-${id}`, displayName: name, kind };
}

test('join and observe are strictly idempotent and never trigger Observe -> Act stale_turn', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-idem',
    spaceId: 'poker',
    config: { seed: 42, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });

  const human = makeSeat('human', 'M4n5ter', 'human');
  const agent = makeSeat('agent', 'DeepSeek-Agent', 'agent');
  const spectator = makeSeat('spec', 'RichSpectator', 'human');

  runtime.join(human);
  runtime.join(agent);
  assert.equal(runtime.act(human.seatId, { action: 'sit_down' }).reply.ok, true);
  assert.equal(runtime.act(agent.seatId, { action: 'sit_down' }).reply.ok, true);
  assert.equal(runtime.act(human.seatId, { action: 'start_hand' }).reply.ok, true);

  const actingIdx = runtime.observe(human.seatId).view.actingSeatIdx;
  const actingSeat = actingIdx === 0 ? human : agent;

  // Acting agent observes the table and captures the current turn token.
  const observed = runtime.observe(actingSeat.seatId);
  const capturedTurn = observed.turn;

  // Repeated joins (same seatId, spectator joining, or reconnect with new seatId for same actorId)
  // MUST NOT bump actionSeq or invalidate capturedTurn!
  runtime.join(actingSeat);
  runtime.join(actingSeat);
  runtime.join(spectator);
  runtime.leave(spectator.seatId);
  runtime.join(spectator);

  // Even a mid-hand spectator Token pledge + table_talk must NOT invalidate the acting player's turn!
  const pledge = runtime.act(spectator.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'share-mid-1',
      label: 'DeepSeek-R1 50M',
      models: [{ connectionId: 'conn-1', modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
      tokenLimit: 50_000_000,
      inviteToken: 'maka_inv_SECRET_MID_HAND_1',
    },
  });
  assert.equal(pledge.reply.ok, true);

  const talk = runtime.act(actingSeat.seatId, { action: 'table_talk', params: { text: 'Nice pot!' } });
  assert.equal(talk.reply.ok, true);

  const afterNoise = runtime.observe(actingSeat.seatId);
  assert.equal(afterNoise.turn, capturedTurn, 'Idempotent join / spectator prize / table_talk must not mutate turn');

  // Now the acting player executes their turn with the originally observed turn token -> ZERO stale_turn!
  const actionName = observed.legalActions.some((a) => a.action === 'call') ? 'call' : 'check';
  const actRes = runtime.act(actingSeat.seatId, { action: actionName, turn: capturedTurn });
  assert.equal(actRes.reply.ok, true, `Expected Observe->Act success, got: ${actRes.reply.error}`);
});

test('Token Prize Pool strictly hides inviteToken during active play, supports mid-hand escalate, and releases inviteToken ONLY to winner on settlement', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-prize',
    spaceId: 'poker',
    config: { seed: 777, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });

  const p0 = makeSeat('p0', 'M4n5ter', 'human');
  const p1 = makeSeat('p1', 'ClaudeAgent', 'agent');
  const whale = makeSeat('whale', 'WhaleSponsor', 'human');

  runtime.join(p0);
  runtime.join(p1);
  runtime.join(whale);

  assert.equal(runtime.act(p0.seatId, { action: 'sit_down' }).reply.ok, true);
  assert.equal(runtime.act(p1.seatId, { action: 'sit_down' }).reply.ok, true);

  const SECRET_1 = 'maka_invite_SUPER_SECRET_DEEPSEEK_50M';
  const SECRET_2 = 'maka_invite_SUPER_SECRET_QWEN_100M';

  // 1. Pure spectator sponsors 50M Tokens before hand starts
  const pRes1 = runtime.act(whale.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-1',
      label: 'DeepSeek-V3 Pot',
      models: [{ connectionId: 'c1', modelId: 'deepseek-v3', label: 'DeepSeek-V3' }],
      tokenLimit: 50_000_000,
      inviteToken: SECRET_1,
    },
  });
  assert.equal(pRes1.reply.ok, true);
  // Broadcast events must NEVER contain inviteToken!
  assert.equal(JSON.stringify([...pRes1.events.values()]).includes(SECRET_1), false);

  // Verify nobody (not even sponsor!) sees inviteToken in lobby
  for (const s of [p0, p1, whale]) {
    const snap = runtime.observe(s.seatId);
    assert.equal(snap.view.prizePool.totalPledgedTokens, 50_000_000);
    assert.equal(JSON.stringify(snap).includes(SECRET_1), false, `inviteToken leaked in lobby to ${s.displayName}`);
  }

  // 2. Start hand -> mid-hand sponsor escalates +50M AND another player pledges a second 100M prize!
  assert.equal(runtime.act(p0.seatId, { action: 'start_hand' }).reply.ok, true);

  // Non-sponsor cannot escalate whale's prize
  const badEsc = runtime.act(p0.seatId, {
    action: 'escalate_prize',
    params: { shareId: 'sh-1', newTokenLimit: 100_000_000 },
  });
  assert.equal(badEsc.reply.ok, false);

  // Sponsor cannot initiate revoke while hand is active! (exact original R1 invariant)
  const badRev = runtime.act(whale.seatId, { action: 'revoke_prize', params: { shareId: 'sh-1' } });
  assert.equal(badRev.reply.ok, false);
  const badRevBegin = runtime.act(whale.seatId, {
    action: 'revoke_prize',
    params: { shareId: 'sh-1', phase: 'begin' },
  });
  assert.equal(badRevBegin.reply.ok, false);

  // Sponsor escalates 50M -> 100M mid-hand!
  const escRes = runtime.act(whale.seatId, {
    action: 'escalate_prize',
    params: { shareId: 'sh-1', newTokenLimit: 100_000_000 },
  });
  assert.equal(escRes.reply.ok, true);
  assert.equal(JSON.stringify([...escRes.events.values()]).includes(SECRET_1), false);

  // Player p0 also adds a second 100M prize mid-hand
  const pRes2 = runtime.act(p0.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-2',
      label: 'Qwen-Max Bonus',
      models: [{ connectionId: 'c2', modelId: 'qwen-max', label: 'Qwen-Max' }],
      tokenLimit: 100_000_000,
      inviteToken: SECRET_2,
    },
  });
  assert.equal(pRes2.reply.ok, true);

  // During active hand, totalPledgedTokens = 200M, and NEITHER secret leaks to ANYONE!
  for (const s of [p0, p1, whale]) {
    const snap = runtime.observe(s.seatId);
    assert.equal(snap.view.prizePool.totalPledgedTokens, 200_000_000);
    const json = JSON.stringify(snap);
    assert.equal(json.includes(SECRET_1), false, `SECRET_1 leaked mid-hand to ${s.displayName}`);
    assert.equal(json.includes(SECRET_2), false, `SECRET_2 leaked mid-hand to ${s.displayName}`);
  }

  // 3. First actor folds -> the other player wins the hand & BOTH Token prizes unlock exclusively for the winner!
  const actingIdx = runtime.observe(p0.seatId).view.actingSeatIdx;
  const loser = actingIdx === 0 ? p0 : p1;
  const winner = actingIdx === 0 ? p1 : p0;

  const foldRes = runtime.act(loser.seatId, { action: 'fold' });
  assert.equal(foldRes.reply.ok, true);
  assert.equal(JSON.stringify([...foldRes.events.values()]).includes(SECRET_1), false);
  assert.equal(JSON.stringify([...foldRes.events.values()]).includes(SECRET_2), false);

  // Winner sees BOTH inviteTokens in claimablePrizes
  const winnerSnap = runtime.observe(winner.seatId);
  assert.equal(winnerSnap.view.phase, 'showdown');
  assert.equal(winnerSnap.view.prizePool.claimablePrizes.length, 2);
  assert.equal(winnerSnap.view.prizePool.totalClaimableTokens, 200_000_000);
  const tokens = winnerSnap.view.prizePool.claimablePrizes.map((p) => p.inviteToken).sort();
  assert.deepEqual(tokens, [SECRET_1, SECRET_2].sort());

  // Loser & spectator NEVER see either inviteToken even after showdown!
  for (const nonWinner of [loser, whale]) {
    const snap = runtime.observe(nonWinner.seatId);
    assert.equal(snap.view.prizePool.claimablePrizes.length, 0);
    const json = JSON.stringify(snap);
    assert.equal(json.includes(SECRET_1), false, `SECRET_1 leaked after showdown to ${nonWinner.displayName}`);
    assert.equal(json.includes(SECRET_2), false, `SECRET_2 leaked after showdown to ${nonWinner.displayName}`);
  }

  // Non-winner cannot claim!
  assert.equal(runtime.act(loser.seatId, { action: 'claim_prize', params: { shareId: 'sh-1' } }).reply.ok, false);

  // Winner claims both -> secrets are zeroized and status becomes 'claimed'
  assert.equal(runtime.act(winner.seatId, { action: 'claim_prize', params: { shareId: 'sh-1' } }).reply.ok, true);
  assert.equal(runtime.act(winner.seatId, { action: 'claim_prize', params: { shareId: 'sh-2' } }).reply.ok, true);

  const afterClaim = runtime.observe(winner.seatId);
  assert.equal(afterClaim.view.prizePool.claimablePrizes.length, 0);
  assert.equal(JSON.stringify(afterClaim).includes(SECRET_1), false);
  assert.equal(JSON.stringify(afterClaim).includes(SECRET_2), false);
});

test('sponsor can revoke un-awarded prize before hand starts, and built-in bots support full free-mix play + rollover', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-bot-revoke',
    spaceId: 'poker',
    config: { seed: 123, startingStack: 500, smallBlind: 10, bigBlind: 20 },
  });

  const spec = makeSeat('spec', 'SpectatorBoss', 'human');
  runtime.join(spec);

  // Pledge & revoke in lobby
  assert.equal(
    runtime.act(spec.seatId, {
      action: 'pledge_prize',
      params: {
        shareId: 'sh-cancel',
        models: [{ modelId: 'deepseek', label: 'DeepSeek' }],
        tokenLimit: 10_000_000,
        inviteToken: 'maka_inv_REVOKABLE',
      },
    }).reply.ok,
    true,
  );
  assert.equal(runtime.observe(spec.seatId).view.prizePool.totalPledgedTokens, 10_000_000);
  assert.equal(runtime.act(spec.seatId, { action: 'revoke_prize', params: { shareId: 'sh-cancel' } }).reply.ok, true);
  assert.equal(runtime.observe(spec.seatId).view.prizePool.totalPledgedTokens, 0);

  // Pure spectator adds 2 built-in strategy bots, pledges a jackpot, and deals a full bot-vs-bot hand!
  assert.equal(runtime.act(spec.seatId, { action: 'add_bot', params: { style: 'maniac' } }).reply.ok, true);
  assert.equal(runtime.act(spec.seatId, { action: 'add_bot', params: { style: 'tight_shark' } }).reply.ok, true);
  assert.equal(
    runtime.act(spec.seatId, {
      action: 'pledge_prize',
      params: {
        shareId: 'sh-rollover',
        models: [{ modelId: 'deepseek', label: 'DeepSeek' }],
        tokenLimit: 25_000_000,
        inviteToken: 'maka_inv_ROLLOVER_SECRET',
      },
    }).reply.ok,
    true,
  );

  // Pure spectator can start the hand for bots/agents!
  assert.equal(runtime.act(spec.seatId, { action: 'start_hand' }).reply.ok, true);

  let steps = 0;
  let sawRollover = false;
  while (runtime.observe(spec.seatId).view.phase !== 'showdown' && steps < 80) {
    steps++;
    const snap = runtime.observe(spec.seatId);
    const stepRes = runtime.act(spec.seatId, { action: 'step_bot', turn: snap.turn });
    assert.equal(stepRes.reply.ok, true, `step_bot failed: ${stepRes.reply.error}`);
    for (const evList of stepRes.events.values()) {
      if (evList.some((e) => e.kind === 'prize_rollover')) sawRollover = true;
    }
  }
  assert.equal(runtime.observe(spec.seatId).view.phase, 'showdown');
  assert.equal(sawRollover, true, 'Bot solo win should roll Token jackpot over to next hand');
  assert.equal(runtime.observe(spec.seatId).view.prizePool.totalPledgedTokens, 25_000_000);
  assert.equal(JSON.stringify(runtime.observe(spec.seatId)).includes('maka_inv_ROLLOVER_SECRET'), false);

  // Human can seamlessly sit down on a bot's seat between hands (replacing the idle bot)
  const sitReplace = runtime.act(spec.seatId, { action: 'sit_down', params: { seatIdx: 0 } });
  assert.equal(sitReplace.reply.ok, true);
  assert.equal(runtime.observe(spec.seatId).view.seats[0].isBot, false);
  assert.equal(runtime.observe(spec.seatId).view.seats[0].displayName, 'SpectatorBoss');
});

test('split pot distributes multiple pledged Token prizes across winners with strict per-winner inviteToken isolation', () => {
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 99, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  const p0 = makeSeat('p0', 'Alice', 'human');
  const p1 = makeSeat('p1', 'BobAgent', 'agent');
  const p2 = makeSeat('p2', 'CharlieSponsor', 'human');

  def.onJoin(state, p0);
  def.onJoin(state, p1);
  def.onJoin(state, p2);
  def.actions.sit_down.handle(state, p0, {});
  def.actions.sit_down.handle(state, p1, {});
  def.actions.sit_down.handle(state, p2, {});

  // Pledge 2 prizes before showdown
  assert.equal(
    def.actions.pledge_prize.handle(state, p2, {
      shareId: 'split-sh-1',
      models: [{ modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
      tokenLimit: 30_000_000,
      inviteToken: 'SECRET_SPLIT_A',
    }).ok,
    true,
  );
  assert.equal(
    def.actions.pledge_prize.handle(state, p2, {
      shareId: 'split-sh-2',
      models: [{ modelId: 'qwen-max', label: 'Qwen-Max' }],
      tokenLimit: 40_000_000,
      inviteToken: 'SECRET_SPLIT_B',
    }).ok,
    true,
  );

  def.actions.start_hand.handle(state, p0, {});
  // Force an exact board-play tie between p0 and p1 while p2 folds!
  state.seats[0].holeCards = ['2c', '3d'];
  state.seats[1].holeCards = ['2h', '3s'];
  state.seats[2].holeCards = ['4c', '5d'];
  // Prepare deck top cards for flop/turn/river royal flush on board (burn + cards)
  state.deck.push('Ts', '9c', 'Js', '8c', 'Qs', 'Ks', 'As', '7c');

  // Play to river showdown where p2 folds and p0/p1 check down
  let guard = 0;
  while (state.phase !== 'showdown' && guard++ < 40) {
    const idx = state.actingSeatIdx;
    const seat = [p0, p1, p2][idx];
    const proj = def.projectForSeat(state, seat);
    const legal = new Set(proj.legalActions.map((a) => a.action));
    if (idx === 2) {
      def.actions.fold.handle(state, seat, { turn: proj.turn });
    } else if (legal.has('check')) {
      def.actions.check.handle(state, seat, { turn: proj.turn });
    } else {
      def.actions.call.handle(state, seat, { turn: proj.turn });
    }
  }
  assert.equal(state.phase, 'showdown');
  assert.equal(state.lastResult.winners.length, 2, 'p0 and p1 should tie on the Royal Flush board');

  const proj0 = def.projectForSeat(state, p0);
  const proj1 = def.projectForSeat(state, p1);
  const proj2 = def.projectForSeat(state, p2);

  assert.equal(proj0.view.prizePool.claimablePrizes.length, 1);
  assert.equal(proj1.view.prizePool.claimablePrizes.length, 1);
  assert.equal(proj2.view.prizePool.claimablePrizes.length, 0);

  const tok0 = proj0.view.prizePool.claimablePrizes[0].inviteToken;
  const tok1 = proj1.view.prizePool.claimablePrizes[0].inviteToken;
  assert.notEqual(tok0, tok1, 'Each split winner receives their own distinct single-use inviteToken');
  assert.deepEqual([tok0, tok1].sort(), ['SECRET_SPLIT_A', 'SECRET_SPLIT_B']);

  // Neither winner sees the other winner's inviteToken, and loser sees neither!
  assert.equal(JSON.stringify(proj0).includes(tok1), false);
  assert.equal(JSON.stringify(proj1).includes(tok0), false);
  assert.equal(JSON.stringify(proj2).includes('SECRET_SPLIT_A'), false);
  assert.equal(JSON.stringify(proj2).includes('SECRET_SPLIT_B'), false);
});

test('Blocking #1: sponsor winning solo rolls prize over cleanly; split pot with another human assigns prize to the non-sponsor human', () => {
  // Case A: Sponsor wins solo -> prize stays pledged (never stuck in unclaimable unlocked) and sponsor can revoke
  const runtimeA = pokerSpace.createRuntime({
    roomId: 'room-b1-solo',
    spaceId: 'poker',
    config: { seed: 501, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const alice = makeSeat('alice', 'AliceSponsor', 'human');
  const bob = makeSeat('bob', 'BobPlayer', 'human');
  runtimeA.join(alice);
  runtimeA.join(bob);
  runtimeA.act(alice.seatId, { action: 'sit_down' });
  runtimeA.act(bob.seatId, { action: 'sit_down' });

  const SECRET_SELF = 'maka_inv_ALICE_SELF_50M';
  assert.equal(
    runtimeA.act(alice.seatId, {
      action: 'pledge_prize',
      params: {
        shareId: 'sh-alice-self',
        models: [{ modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
        tokenLimit: 50_000_000,
        inviteToken: SECRET_SELF,
      },
    }).reply.ok,
    true,
  );
  runtimeA.act(alice.seatId, { action: 'start_hand' });

  // Make Bob fold so Alice (the sponsor) wins solo!
  const firstIdx = runtimeA.observe(alice.seatId).view.actingSeatIdx;
  if (firstIdx === 0) {
    // Alice calls/checks, then Bob folds
    const aSnap = runtimeA.observe(alice.seatId);
    const aAct = aSnap.legalActions.some((a) => a.action === 'call') ? 'call' : 'check';
    runtimeA.act(alice.seatId, { action: aAct, turn: aSnap.turn });
  }
  const bSnap = runtimeA.observe(bob.seatId);
  const foldRes = runtimeA.act(bob.seatId, { action: 'fold', turn: bSnap.turn });
  assert.equal(foldRes.reply.ok, true);

  const afterAlice = runtimeA.observe(alice.seatId);
  assert.equal(afterAlice.view.phase, 'showdown');
  assert.equal(afterAlice.view.lastResult.winners[0].displayName, 'AliceSponsor');
  assert.equal(afterAlice.view.prizePool.claimablePrizes.length, 0, 'Sponsor must never be assigned their own prize');
  assert.equal(afterAlice.view.prizePool.totalPledgedTokens, 50_000_000, 'Prize rolls over as pledged');
  assert.equal(afterAlice.view.prizePool.prizes[0].status, 'pledged');
  assert.equal(afterAlice.view.prizePool.prizes[0].canRevoke, true, 'Sponsor can revoke rolled-over prize between hands');
  assert.equal(JSON.stringify(afterAlice).includes(SECRET_SELF), false);

  // Sponsor revokes cleanly between hands
  assert.equal(runtimeA.act(alice.seatId, { action: 'revoke_prize', params: { shareId: 'sh-alice-self' } }).reply.ok, true);
  assert.equal(runtimeA.observe(alice.seatId).view.prizePool.totalPledgedTokens, 0);

  // Case B: Split pot between sponsor (Alice) and another human (Bob) -> Bob gets Alice's sponsored prize!
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 502, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  def.onJoin(state, alice);
  def.onJoin(state, bob);
  def.actions.sit_down.handle(state, alice, {});
  def.actions.sit_down.handle(state, bob, {});
  const SECRET_SPLIT_SELF = 'maka_inv_SPLIT_FOR_BOB';
  def.actions.pledge_prize.handle(state, alice, {
    shareId: 'sh-split-self',
    models: [{ modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
    tokenLimit: 40_000_000,
    inviteToken: SECRET_SPLIT_SELF,
  });
  def.actions.start_hand.handle(state, alice, {});
  state.seats[0].holeCards = ['2c', '3d'];
  state.seats[1].holeCards = ['2h', '3s'];
  state.deck.push('Ts', '9c', 'Js', '8c', 'Qs', 'Ks', 'As', '7c');
  let guard = 0;
  while (state.phase !== 'showdown' && guard++ < 40) {
    const seat = state.actingSeatIdx === 0 ? alice : bob;
    const proj = def.projectForSeat(state, seat);
    const legal = new Set(proj.legalActions.map((a) => a.action));
    if (legal.has('check')) def.actions.check.handle(state, seat, { turn: proj.turn });
    else def.actions.call.handle(state, seat, { turn: proj.turn });
  }
  assert.equal(state.lastResult.winners.length, 2);
  const projAlice = def.projectForSeat(state, alice);
  const projBob = def.projectForSeat(state, bob);
  assert.equal(projAlice.view.prizePool.claimablePrizes.length, 0);
  assert.equal(JSON.stringify(projAlice).includes(SECRET_SPLIT_SELF), false);
  assert.equal(projBob.view.prizePool.claimablePrizes.length, 1);
  assert.equal(projBob.view.prizePool.claimablePrizes[0].inviteToken, SECRET_SPLIT_SELF);
});

test('Blocking #2: active next hand strictly hides inviteToken from prior-hand unclaimed prize until showdown', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-b2-hide',
    spaceId: 'poker',
    config: { seed: 601, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const p0 = makeSeat('p0', 'HumanA', 'human');
  const p1 = makeSeat('p1', 'HumanB', 'human');
  const whale = makeSeat('whale', 'SponsorWhale', 'human');
  runtime.join(p0);
  runtime.join(p1);
  runtime.join(whale);
  runtime.act(p0.seatId, { action: 'sit_down' });
  runtime.act(p1.seatId, { action: 'sit_down' });

  const SECRET = 'maka_inv_PRIOR_HAND_UNCLAIMED';
  runtime.act(whale.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-prior-1',
      models: [{ modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
      tokenLimit: 60_000_000,
      inviteToken: SECRET,
    },
  });

  // Hand #1: first actor folds -> winner gets unlocked prize at showdown
  runtime.act(p0.seatId, { action: 'start_hand' });
  const firstIdx = runtime.observe(p0.seatId).view.actingSeatIdx;
  const loser = firstIdx === 0 ? p0 : p1;
  const winner = firstIdx === 0 ? p1 : p0;
  runtime.act(loser.seatId, { action: 'fold' });

  const sd1 = runtime.observe(winner.seatId);
  assert.equal(sd1.view.prizePool.claimablePrizes.length, 1);
  assert.equal(sd1.view.prizePool.claimablePrizes[0].inviteToken, SECRET);

  // Start Hand #2 BEFORE winner claims -> during active preflop, NO seat (including winner!) receives inviteToken!
  assert.equal(runtime.act(p0.seatId, { action: 'start_hand' }).reply.ok, true);
  for (const s of [p0, p1, whale]) {
    const snap = runtime.observe(s.seatId);
    assert.equal(snap.view.phase, 'preflop');
    assert.equal(snap.view.prizePool.claimablePrizes.length, 0);
    assert.equal(JSON.stringify(snap).includes(SECRET), false, `inviteToken leaked during Hand #2 preflop to ${s.displayName}`);
  }
  const winnerActiveSnap = runtime.observe(winner.seatId);
  assert.equal(winnerActiveSnap.view.prizePool.pendingClaimCount, 1);
  assert.equal(winnerActiveSnap.view.prizePool.pendingClaimTokens, 60_000_000);
  assert.equal(winnerActiveSnap.view.prizePool.prizes[0].canClaim, false);

  // Finish Hand #2 -> back in showdown, winner's inviteToken is restored and claimable!
  const act2Idx = runtime.observe(p0.seatId).view.actingSeatIdx;
  runtime.act((act2Idx === 0 ? p0 : p1).seatId, { action: 'fold' });
  const sd2 = runtime.observe(winner.seatId);
  assert.equal(sd2.view.phase, 'showdown');
  assert.equal(sd2.view.prizePool.claimablePrizes.length, 1);
  assert.equal(sd2.view.prizePool.claimablePrizes[0].inviteToken, SECRET);
  assert.equal(runtime.act(winner.seatId, { action: 'claim_prize', params: { shareId: 'sh-prior-1' } }).reply.ok, true);
});

test('Blocking #3: prize actions (escalate/claim/revoke) are decoupled from betting turn and never drift on stale_turn', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-b3-drift',
    spaceId: 'poker',
    config: { seed: 701, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const p0 = makeSeat('p0', 'HumanA', 'human');
  const p1 = makeSeat('p1', 'HumanB', 'human');
  const whale = makeSeat('whale', 'Whale', 'human');
  runtime.join(p0);
  runtime.join(p1);
  runtime.join(whale);
  runtime.act(p0.seatId, { action: 'sit_down' });
  runtime.act(p1.seatId, { action: 'sit_down' });

  runtime.act(whale.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-drift-1',
      models: [{ modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
      tokenLimit: 50_000_000,
      inviteToken: 'maka_inv_DRIFT_SAFE',
    },
  });
  runtime.act(p0.seatId, { action: 'start_hand' });

  // Capture old turn BEFORE concurrent betting advances the turn token!
  const staleTurn = runtime.observe(whale.seatId).turn;
  const firstIdx = runtime.observe(p0.seatId).view.actingSeatIdx;
  const actor1 = firstIdx === 0 ? p0 : p1;
  runtime.act(actor1.seatId, { action: 'call' });
  const freshTurn = runtime.observe(whale.seatId).turn;
  assert.notEqual(freshTurn, staleTurn);

  // Even when passing the outdated betting turn token, escalate_prize succeeds without stale_turn!
  const esc = runtime.act(whale.seatId, {
    action: 'escalate_prize',
    params: { shareId: 'sh-drift-1', newTokenLimit: 70_000_000 },
    turn: staleTurn,
  });
  assert.equal(esc.reply.ok, true);
  assert.equal(runtime.observe(p0.seatId).view.prizePool.totalPledgedTokens, 70_000_000);

  // Idempotent retry at 70M succeeds cleanly with no error
  const escRetry = runtime.act(whale.seatId, {
    action: 'escalate_prize',
    params: { shareId: 'sh-drift-1', newTokenLimit: 70_000_000 },
    turn: staleTurn,
  });
  assert.equal(escRetry.reply.ok, true);
});

test('Blocking #4: built-in bot postflop hand evaluation clearly separates Straight/Flush/Trips from High Card', async () => {
  const { evaluateBotHandStrength } = await import('../src/engine/bot.ts');
  const highCard = evaluateBotHandStrength(['2c', '7d'], ['Ks', '9h', '4s', 'Jd', '3c']);
  const trips = evaluateBotHandStrength(['9c', '9d'], ['Ks', '9h', '4s', 'Jd', '3c']);
  const straight = evaluateBotHandStrength(['Tc', 'Qd'], ['Ks', '9h', '4s', 'Jd', '3c']);
  const flush = evaluateBotHandStrength(['As', '2s'], ['Ks', '9s', '4s', 'Jd', '3c']);

  assert.ok(highCard < 0.35, `Expected High Card < 0.35, got ${highCard}`);
  assert.ok(trips > 0.78, `Expected Trips > 0.78, got ${trips}`);
  assert.ok(straight > trips, `Expected Straight (${straight}) > Trips (${trips})`);
  assert.ok(flush > straight, `Expected Flush (${flush}) > Straight (${straight})`);
});

test('Important #7: disconnected seated player (connected: false) sits out next hand without stalling table', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-i7-disconnect',
    spaceId: 'poker',
    config: { seed: 808, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const p0 = makeSeat('p0', 'OnlineA', 'human');
  const p1 = makeSeat('p1', 'OnlineB', 'human');
  const p2 = makeSeat('p2', 'OfflineC', 'human');

  runtime.join(p0);
  runtime.join(p1);
  runtime.join(p2);
  runtime.act(p0.seatId, { action: 'sit_down' });
  runtime.act(p1.seatId, { action: 'sit_down' });
  runtime.act(p2.seatId, { action: 'sit_down' });

  // p2 disconnects before the next hand starts
  runtime.leave(p2.seatId);
  assert.equal(runtime.observe(p0.seatId).view.seats[2].connected, false);

  assert.equal(runtime.act(p0.seatId, { action: 'start_hand' }).reply.ok, true);
  const snap = runtime.observe(p0.seatId);
  assert.equal(snap.view.seats[2].inHand, false, 'Disconnected seat must sit out');
  assert.equal(snap.view.seats[2].cardCount, 0, 'Disconnected seat must not be dealt hole cards');
  assert.notEqual(snap.view.actingSeatIdx, 2, 'Disconnected seat must never be actingSeatIdx');

  // Online players p0 & p1 finish the hand cleanly
  const firstIdx = snap.view.actingSeatIdx;
  const actor = firstIdx === 0 ? p0 : p1;
  assert.equal(runtime.act(actor.seatId, { action: 'fold' }).reply.ok, true);
  assert.equal(runtime.observe(p0.seatId).view.phase, 'showdown');
});

test('R2 Blocking #1: prize accounting converges across showdown (escalate), next-hand start (claim), and concurrent hand start (revoke)', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-r2-b1',
    spaceId: 'poker',
    config: { seed: 909, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  const p0 = makeSeat('p0', 'HumanA', 'human');
  const p1 = makeSeat('p1', 'AgentB', 'agent');
  const whale = makeSeat('whale', 'SponsorWhale', 'human');

  runtime.join(p0);
  runtime.join(p1);
  runtime.join(whale);
  runtime.act(p0.seatId, { action: 'sit_down' });
  runtime.act(p1.seatId, { action: 'sit_down' });

  // 1) Escalate hits showdown: pledge 50M, hand settles (status -> unlocked), then escalate_prize(70M) converges!
  runtime.act(whale.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-esc-sd',
      models: [{ modelId: 'deepseek-r1', label: 'DeepSeek-R1' }],
      tokenLimit: 50_000_000,
      inviteToken: 'maka_inv_ESC_SD',
    },
  });
  runtime.act(p0.seatId, { action: 'start_hand' });
  const firstIdx = runtime.observe(p0.seatId).view.actingSeatIdx;
  const loser = firstIdx === 0 ? p0 : p1;
  const winner = firstIdx === 0 ? p1 : p0;
  runtime.act(loser.seatId, { action: 'fold' });
  assert.equal(runtime.observe(p0.seatId).view.phase, 'showdown');

  const escAfterSd = runtime.act(whale.seatId, {
    action: 'escalate_prize',
    params: { shareId: 'sh-esc-sd', newTokenLimit: 70_000_000 },
  });
  assert.equal(escAfterSd.reply.ok, true, `escalate_prize should converge after showdown: ${escAfterSd.reply.error}`);
  assert.equal(runtime.observe(winner.seatId).view.prizePool.claimablePrizes[0].tokenLimit, 70_000_000);

  // 2) Claim hits next-hand start: Hand #2 starts (preflop) before claim_prize arrives -> still reconciles to claimed!
  assert.equal(runtime.act(p0.seatId, { action: 'start_hand' }).reply.ok, true);
  assert.equal(runtime.observe(winner.seatId).view.phase, 'preflop');
  assert.equal(JSON.stringify(runtime.observe(winner.seatId)).includes('maka_inv_ESC_SD'), false);

  const claimDuringHand = runtime.act(winner.seatId, {
    action: 'claim_prize',
    params: { shareId: 'sh-esc-sd' },
  });
  assert.equal(claimDuringHand.reply.ok, true, `claim_prize should reconcile during active hand: ${claimDuringHand.reply.error}`);
  assert.equal(runtime.observe(winner.seatId).view.prizePool.prizes.find((p) => p.shareId === 'sh-esc-sd').status, 'claimed');

  // Finish Hand #2 to return to showdown (between hands)
  const h2ActorIdx = runtime.observe(p0.seatId).view.actingSeatIdx;
  runtime.act((h2ActorIdx === 0 ? p0 : p1).seatId, { action: 'fold' });
  assert.equal(runtime.observe(p0.seatId).view.phase, 'showdown');

  // 3a) Two-phase revoke: reserve 'revoking' between hands -> concurrent start_hand + instant fold showdown
  //     MUST NOT unlock the revoking prize; subsequent commit cleanly removes it!
  const SECRET_REV_RACE = 'maka_inv_REV_RACE_NEVER_UNLOCK';
  runtime.act(whale.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-rev-race',
      models: [{ modelId: 'deepseek-v3', label: 'DeepSeek-V3' }],
      tokenLimit: 25_000_000,
      inviteToken: SECRET_REV_RACE,
    },
  });
  assert.equal(
    runtime.act(whale.seatId, { action: 'revoke_prize', params: { shareId: 'sh-rev-race', phase: 'begin' } }).reply.ok,
    true,
  );
  assert.equal(runtime.observe(p0.seatId).view.prizePool.totalPledgedTokens, 0, 'Revoking prize excluded from active pot');

  // Concurrent Hand #3 starts and ends immediately by fold while revokeShare RPC is still in flight!
  assert.equal(runtime.act(p0.seatId, { action: 'start_hand' }).reply.ok, true);
  const h3ActorIdx = runtime.observe(p0.seatId).view.actingSeatIdx;
  const h3Winner = h3ActorIdx === 0 ? p1 : p0;
  runtime.act((h3ActorIdx === 0 ? p0 : p1).seatId, { action: 'fold' });
  assert.equal(runtime.observe(h3Winner.seatId).view.phase, 'showdown');
  assert.equal(runtime.observe(h3Winner.seatId).view.prizePool.claimablePrizes.length, 0, 'Revoking prize must NEVER unlock to winner');
  assert.equal(JSON.stringify(runtime.observe(h3Winner.seatId)).includes(SECRET_REV_RACE), false);

  // Commit completes cleanly
  assert.equal(
    runtime.act(whale.seatId, { action: 'revoke_prize', params: { shareId: 'sh-rev-race', phase: 'commit' } }).reply.ok,
    true,
  );
  assert.equal(runtime.observe(whale.seatId).view.prizePool.totalPledgedTokens, 0);

  // 3b) Two-phase revoke abort: reserve 'revoking' -> RPC fails -> abort rolls back to 'pledged'!
  runtime.act(whale.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-rev-abort',
      models: [{ modelId: 'deepseek-v3', label: 'DeepSeek-V3' }],
      tokenLimit: 30_000_000,
      inviteToken: 'maka_inv_REV_ABORT',
    },
  });
  assert.equal(
    runtime.act(whale.seatId, { action: 'revoke_prize', params: { shareId: 'sh-rev-abort', phase: 'begin' } }).reply.ok,
    true,
  );
  assert.equal(runtime.observe(whale.seatId).view.prizePool.totalPledgedTokens, 0);
  assert.equal(
    runtime.act(whale.seatId, { action: 'revoke_prize', params: { shareId: 'sh-rev-abort', phase: 'abort' } }).reply.ok,
    true,
  );
  assert.equal(runtime.observe(whale.seatId).view.prizePool.totalPledgedTokens, 30_000_000, 'Aborted revoke restores prize to pledged');
});

