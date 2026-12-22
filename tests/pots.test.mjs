import assert from 'node:assert/strict';
import test from 'node:test';
import pokerSpace, { buildSidePots, settlePots } from '../dist/room.host.js';

test('builds multi-way side pots, returns uncalled excess, and settles accurately', () => {
  // Seat 0: short stack 100 all-in (best hand)
  // Seat 1: medium stack 300 all-in (second best hand)
  // Seat 2: folded after putting in 150
  // Seat 3: big stack 500 (worst hand; 200 is uncalled above seat 1's 300)
  const contributions = [
    { seatIdx: 0, contributed: 100, folded: false },
    { seatIdx: 1, contributed: 300, folded: false },
    { seatIdx: 2, contributed: 150, folded: true },
    { seatIdx: 3, contributed: 500, folded: false },
  ];

  const built = buildSidePots(contributions);
  assert.equal(built.pots.length, 2);
  assert.deepEqual(built.pots[0], { amount: 400, eligibleSeats: [0, 1, 3] });
  assert.deepEqual(built.pots[1], { amount: 450, eligibleSeats: [1, 3] });
  assert.deepEqual(built.uncalledReturns, [{ seatIdx: 3, amount: 200 }]);

  const settled = settlePots(contributions, { 0: 900, 1: 700, 3: 500 }, 0, 8);
  assert.equal(settled.wonBySeat[0], 400);
  assert.equal(settled.wonBySeat[1], 450);
  assert.equal(settled.wonBySeat[3], undefined, 'Uncalled return must not appear in wonBySeat');
  assert.equal(settled.totalsBySeat[0], 400);
  assert.equal(settled.totalsBySeat[1], 450);
  assert.equal(settled.totalsBySeat[3], 200);

  const totalIn = contributions.reduce((s, p) => s + p.contributed, 0);
  const totalOut = Object.values(settled.totalsBySeat).reduce((s, v) => s + v, 0);
  assert.equal(totalOut, totalIn);
});

test('splits uncalled excess above folded intermediate bettor into uncalledReturns instead of a single-player side pot', () => {
  // Seat 0: all-in 100 (live)
  // Seat 1: bet 200 then folded
  // Seat 2: bet 500 (live) -> 300 above max other contribution (200) is uncalled!
  const contributions = [
    { seatIdx: 0, contributed: 100, folded: false },
    { seatIdx: 1, contributed: 200, folded: true },
    { seatIdx: 2, contributed: 500, folded: false },
  ];

  const built = buildSidePots(contributions);
  assert.deepEqual(built.uncalledReturns, [{ seatIdx: 2, amount: 300 }]);
  // Main pot: 100*3 = 300 [0, 2]; Side pot: (200-100)*2 = 200 [2] (matched against folded seat 1)
  assert.deepEqual(built.pots, [
    { amount: 300, eligibleSeats: [0, 2] },
    { amount: 200, eligibleSeats: [2] },
  ]);

  const settled = settlePots(contributions, { 0: 900, 2: 400 }, 0, 8);
  assert.equal(settled.wonBySeat[0], 300);
  assert.equal(settled.wonBySeat[2], 200);
  assert.equal(settled.totalsBySeat[0], 300);
  assert.equal(settled.totalsBySeat[2], 500);
  assert.equal(settled.totalsBySeat[0] + settled.totalsBySeat[2], 800);
});

test('showdown lastResult.winners never reports a losing player\'s uncalled return as a winner', () => {
  const def = pokerSpace.definition;
  const state = def.initialState({ seed: 5, startingStack: 1000, smallBlind: 10, bigBlind: 20 });
  const p0 = { seatId: 's0', actorId: 'a0', memberId: 'm0', displayName: 'Short', kind: 'human' };
  const p1 = { seatId: 's1', actorId: 'a1', memberId: 'm1', displayName: 'Big', kind: 'agent' };
  def.actions.sit_down.handle(state, p0, { seatIdx: 0 });
  def.actions.sit_down.handle(state, p1, { seatIdx: 1 });

  // Heads-up where Seat 0 (Big, Dealer/SB acting first preflop) has 1000 and Seat 1 (Short, BB) has 100.
  state.seats[0].stack = 1000;
  state.seats[1].stack = 100;
  def.actions.start_hand.handle(state, p0, {});

  // Force Short (seat 1) to hold a guaranteed Royal Flush over Big's low cards.
  state.seats[0].holeCards = ['2c', '7d'];
  state.seats[1].holeCards = ['As', 'Ks'];
  // Set top of deck so burn + flop + burn + turn + burn + river produces Qs Js Ts 3h 4c.
  state.deck.push('4c', '9d', '3h', '8d', 'Ts', 'Js', 'Qs', '6d');

  // Big (seat 0) shoves all-in 1000 first; Short (seat 1) calls all-in for 100 (900 uncalled return to Big).
  assert.equal(def.actions.all_in.handle(state, p0, {}).ok, true);
  assert.equal(def.actions.call.handle(state, p1, {}).ok, true);
  assert.equal(state.phase, 'showdown');

  // Only Short won the 200 pot; Big's 900 is an uncalledReturn, NOT a winner entry.
  assert.equal(state.lastResult.winners.length, 1);
  assert.equal(state.lastResult.winners[0].seatIdx, 1);
  assert.equal(state.lastResult.winners[0].wonAmount, 200);
  assert.deepEqual(state.lastResult.uncalledReturns, [{ seatIdx: 0, amount: 900 }]);
  assert.equal(state.seats[0].stack, 900);
  assert.equal(state.seats[1].stack, 200);
});

test('distributes odd chips clockwise starting left of the dealer button', () => {
  const clean = [
    { seatIdx: 1, contributed: 33, folded: false },
    { seatIdx: 3, contributed: 33, folded: false },
    { seatIdx: 5, contributed: 33, folded: false },
    { seatIdx: 2, contributed: 2, folded: true },
  ];

  const resDealer1 = settlePots(clean, { 1: 500, 3: 500, 5: 500 }, 1, 8);
  assert.equal(resDealer1.totalsBySeat[3], 34);
  assert.equal(resDealer1.totalsBySeat[5], 34);
  assert.equal(resDealer1.totalsBySeat[1], 33);

  const resDealer4 = settlePots(clean, { 1: 500, 3: 500, 5: 500 }, 4, 8);
  assert.equal(resDealer4.totalsBySeat[5], 34);
  assert.equal(resDealer4.totalsBySeat[1], 34);
  assert.equal(resDealer4.totalsBySeat[3], 33);
});
