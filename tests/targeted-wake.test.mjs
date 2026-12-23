import assert from 'node:assert/strict';
import test from 'node:test';
import pokerSpace from '../dist/room.host.js';

function makeSeat(id, name, kind) {
  return { seatId: `s-${id}`, actorId: `a-${id}`, memberId: `m-${id}`, displayName: name, kind };
}

test('targeted wake: wakes strictly the single acting AI Agent and never broadcasts to idle Agents or humans', () => {
  const initMeta = pokerSpace.__makaHostCall('init', {
    roomId: 'room-wake-wire',
    spaceId: 'poker',
    config: { seed: 42, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  assert.deepEqual(initMeta.wakeupOn, [], 'broad event wakeupOn must be disabled');

  const runtime = pokerSpace.createRuntime({
    roomId: 'room-wake-agents',
    spaceId: 'poker',
    config: { seed: 42, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });

  // Seat 0: Agent A (BTN), Seat 1: Agent B (SB), Seat 2: Agent C (BB), Seat 3: Human (UTG on hand #1)
  const agentA = makeSeat('agentA', 'Agent A', 'agent');
  const agentB = makeSeat('agentB', 'Agent B', 'agent');
  const agentC = makeSeat('agentC', 'Agent C', 'agent');
  const human = makeSeat('human', 'M4n5ter', 'human');

  for (const p of [agentA, agentB, agentC, human]) {
    const j = runtime.join(p);
    assert.deepEqual(j.wake, []);
    const s = runtime.act(p.seatId, { action: 'sit_down' });
    assert.equal(s.reply.ok, true);
    assert.deepEqual(s.wake, []);
  }

  // Hand #1: dealer=0 (Agent A), SB=1 (Agent B), BB=2 (Agent C), first to act UTG=3 (Human)
  const startRes = runtime.act(human.seatId, { action: 'start_hand' });
  assert.equal(startRes.reply.ok, true);
  let view = runtime.observe(human.seatId).view;
  assert.equal(view.actingSeatIdx, 3);
  assert.deepEqual(startRes.wake, [], 'human turn must not wake any Agent');

  // Human calls -> turn moves to Agent A (seat 0); strictly wake [agentA]
  const humanCall = runtime.act(human.seatId, {
    action: 'call',
    turn: runtime.observe(human.seatId).turn,
  });
  assert.equal(humanCall.reply.ok, true);
  assert.equal(runtime.observe(human.seatId).view.actingSeatIdx, 0);
  assert.deepEqual(humanCall.wake, [agentA.seatId]);

  // Out-of-band actions (table_talk, pledge_prize, escalate_prize) must never re-wake Agent A or wake others
  const talkRes = runtime.act(human.seatId, { action: 'table_talk', params: { text: 'Gl hf!' } });
  assert.equal(talkRes.reply.ok, true);
  assert.deepEqual(talkRes.wake, []);

  const pledgeRes = runtime.act(human.seatId, {
    action: 'pledge_prize',
    params: {
      shareId: 'sh-wake-1',
      models: [{ modelId: 'gpt-5', label: 'GPT-5' }],
      tokenLimit: 10_000_000,
      inviteToken: 'secret-token-1',
    },
  });
  assert.equal(pledgeRes.reply.ok, true);
  assert.deepEqual(pledgeRes.wake, []);

  const escRes = runtime.act(human.seatId, {
    action: 'escalate_prize',
    params: { shareId: 'sh-wake-1', newTokenLimit: 20_000_000 },
  });
  assert.equal(escRes.reply.ok, true);
  assert.deepEqual(escRes.wake, []);

  // Agent A calls -> turn moves to Agent B (seat 1); strictly wake [agentB] (never A or C)
  const aCall = runtime.act(agentA.seatId, {
    action: 'call',
    turn: runtime.observe(agentA.seatId).turn,
  });
  assert.equal(aCall.reply.ok, true);
  assert.equal(runtime.observe(human.seatId).view.actingSeatIdx, 1);
  assert.deepEqual(aCall.wake, [agentB.seatId]);

  // Agent B calls -> turn moves to Agent C (seat 2); strictly wake [agentC] (never A or B)
  const bCall = runtime.act(agentB.seatId, {
    action: 'call',
    turn: runtime.observe(agentB.seatId).turn,
  });
  assert.equal(bCall.reply.ok, true);
  assert.equal(runtime.observe(human.seatId).view.actingSeatIdx, 2);
  assert.deepEqual(bCall.wake, [agentC.seatId]);
});

test('targeted wake: built-in clay bot turn returns empty wake, and step_bot wakes the next real AI Agent', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-wake-bot',
    spaceId: 'poker',
    config: { seed: 77, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });

  // Seat 0: Human (BTN), Seat 1: Agent A (SB), Seat 2: Agent C (BB), Seat 3: Built-in clay bot (UTG on hand #1)
  const human = makeSeat('human', 'M4n5ter', 'human');
  const agentA = makeSeat('agentA', 'Agent A', 'agent');
  const agentC = makeSeat('agentC', 'Agent C', 'agent');

  for (const p of [human, agentA, agentC]) {
    runtime.join(p);
    assert.equal(runtime.act(p.seatId, { action: 'sit_down' }).reply.ok, true);
  }
  const addBotRes = runtime.act(human.seatId, {
    action: 'add_bot',
    params: { seatIdx: 3, name: 'ClayBot', style: 'calling_station' },
  });
  assert.equal(addBotRes.reply.ok, true);
  assert.deepEqual(addBotRes.wake, []);

  // Hand #1: dealer=0 (Human), SB=1 (Agent A), BB=2 (Agent C), first actor UTG=3 (ClayBot)
  const startRes = runtime.act(human.seatId, { action: 'start_hand' });
  assert.equal(startRes.reply.ok, true);
  assert.equal(runtime.observe(human.seatId).view.actingSeatIdx, 3);
  assert.deepEqual(startRes.wake, [], 'built-in clay bot turn must never wake any Agent');

  // Step ClayBot -> turn moves to Human (seat 0) -> wake stays []
  const botStep1 = runtime.act(human.seatId, {
    action: 'step_bot',
    turn: runtime.observe(human.seatId).turn,
  });
  assert.equal(botStep1.reply.ok, true);
  assert.equal(runtime.observe(human.seatId).view.actingSeatIdx, 0);
  assert.deepEqual(botStep1.wake, [], 'human turn after bot step must not wake any Agent');

  // Now put ClayBot right before Agent C:
  // Seat 0: Agent A (BTN), Seat 1: ClayBot (SB), Seat 2: Agent C (BB), Seat 3: Human (UTG)
  const runtime2 = pokerSpace.createRuntime({
    roomId: 'room-wake-bot-to-agent',
    spaceId: 'poker',
    config: { seed: 99, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });
  runtime2.join(agentA);
  runtime2.join(agentC);
  runtime2.join(human);
  assert.equal(runtime2.act(agentA.seatId, { action: 'sit_down', params: { seatIdx: 0 } }).reply.ok, true);
  assert.equal(
    runtime2.act(human.seatId, { action: 'add_bot', params: { seatIdx: 1, name: 'ClayBot', style: 'calling_station' } }).reply.ok,
    true,
  );
  assert.equal(runtime2.act(agentC.seatId, { action: 'sit_down', params: { seatIdx: 2 } }).reply.ok, true);
  assert.equal(runtime2.act(human.seatId, { action: 'sit_down', params: { seatIdx: 3 } }).reply.ok, true);

  assert.equal(runtime2.act(human.seatId, { action: 'start_hand' }).reply.ok, true);
  // UTG=3 (Human) -> calls -> wakes Agent A (seat 0)
  const hCall = runtime2.act(human.seatId, { action: 'call', turn: runtime2.observe(human.seatId).turn });
  assert.equal(hCall.reply.ok, true);
  assert.deepEqual(hCall.wake, [agentA.seatId]);

  // Agent A calls -> turn moves to ClayBot (seat 1) -> wake must be []
  const aCall = runtime2.act(agentA.seatId, { action: 'call', turn: runtime2.observe(agentA.seatId).turn });
  assert.equal(aCall.reply.ok, true);
  assert.equal(runtime2.observe(human.seatId).view.actingSeatIdx, 1);
  assert.deepEqual(aCall.wake, [], 'moving to built-in clay bot must not wake any Agent');

  // ClayBot steps -> turn moves to Agent C (seat 2) -> step_bot strictly wakes [agentC]
  const botStepToC = runtime2.act(human.seatId, {
    action: 'step_bot',
    turn: runtime2.observe(human.seatId).turn,
  });
  assert.equal(botStepToC.reply.ok, true);
  assert.equal(runtime2.observe(human.seatId).view.actingSeatIdx, 2);
  assert.deepEqual(botStepToC.wake, [agentC.seatId], 'bot finishing its step before Agent C must strictly wake [agentC]');
});

test('targeted wake: acting player standing up mid-hand wakes the next acting AI Agent without waking on non-actor stand_up', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-wake-standup',
    spaceId: 'poker',
    config: { seed: 123, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
  });

  const agentA = makeSeat('agentA', 'Agent A', 'agent');
  const agentB = makeSeat('agentB', 'Agent B', 'agent');
  const human = makeSeat('human', 'M4n5ter', 'human');
  const extraHuman = makeSeat('human2', 'Guest', 'human');

  for (const p of [agentA, agentB, human, extraHuman]) {
    runtime.join(p);
    assert.equal(runtime.act(p.seatId, { action: 'sit_down' }).reply.ok, true);
  }

  // Hand #1: dealer=0 (Agent A), SB=1 (Agent B), BB=2 (human), UTG=3 (extraHuman)
  const startRes = runtime.act(human.seatId, { action: 'start_hand' });
  assert.equal(startRes.reply.ok, true);
  assert.equal(runtime.observe(human.seatId).view.actingSeatIdx, 3);
  assert.deepEqual(startRes.wake, []);

  // Acting seat (extraHuman, seat 3) stands up mid-hand -> turn hands over to Agent A (seat 0) -> wakes [agentA]
  const standRes = runtime.act(extraHuman.seatId, { action: 'stand_up' });
  assert.equal(standRes.reply.ok, true);
  assert.equal(runtime.observe(human.seatId).view.actingSeatIdx, 0);
  assert.deepEqual(standRes.wake, [agentA.seatId]);

  // Non-acting seat (human, seat 2) stands up while Agent A is still acting -> no turn handover, no duplicate wake
  const nonActorStand = runtime.act(human.seatId, { action: 'stand_up' });
  assert.equal(nonActorStand.reply.ok, true);
  assert.equal(runtime.observe(agentA.seatId).view.actingSeatIdx, 0);
  assert.deepEqual(nonActorStand.wake, []);
});
