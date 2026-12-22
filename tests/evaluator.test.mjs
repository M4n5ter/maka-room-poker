import assert from 'node:assert/strict';
import test from 'node:test';
import { compareHands, evaluateBestHand } from '../dist/room.host.js';

test('evaluates all 10 Texas Hold\'em hand categories in strict ranking order', () => {
  const samples = [
    ['High Card', ['Ah', 'Jd', '9c', '6s', '4h', '3d', '2c'], 'high_card'],
    ['One Pair', ['As', 'Ad', 'Kc', '9h', '5s', '3d', '2c'], 'one_pair'],
    ['Two Pair', ['Ks', 'Kd', '9h', '9c', 'As', '4d', '2h'], 'two_pair'],
    ['Three of a Kind', ['Qs', 'Qd', 'Qh', 'Ac', '8s', '4d', '2c'], 'three_of_a_kind'],
    ['Wheel Straight A-2-3-4-5', ['As', '2d', '3c', '4h', '5s', 'Kd', '9c'], 'straight'],
    ['Broadway Straight', ['Ts', 'Jd', 'Qc', 'Kh', 'As', '3d', '2c'], 'straight'],
    ['Flush', ['Ah', 'Jh', '8h', '5h', '2h', 'Kd', 'Kc'], 'flush'],
    ['Full House', ['Ks', 'Kd', 'Kh', 'Tc', 'Td', '2s', '2h'], 'full_house'],
    ['Four of a Kind', ['9s', '9d', '9h', '9c', 'As', 'Kd', '2c'], 'four_of_a_kind'],
    ['Steel Wheel Straight Flush', ['5s', '4s', '3s', '2s', 'As', 'Kh', 'Qd'], 'straight_flush'],
    ['Nine-High Straight Flush', ['9h', '8h', '7h', '6h', '5h', 'As', 'Ad'], 'straight_flush'],
    ['Royal Flush', ['As', 'Ks', 'Qs', 'Js', 'Ts', '9s', '2d'], 'royal_flush'],
  ];

  const evals = samples.map(([name, cards, expectedCat]) => {
    const res = evaluateBestHand(cards);
    assert.equal(res.categoryName, expectedCat, `${name}: expected ${expectedCat}, got ${res.categoryName}`);
    assert.equal(res.bestFive.length, 5);
    return { name, res };
  });

  for (let i = 1; i < evals.length; i++) {
    assert.ok(
      compareHands(evals[i].res, evals[i - 1].res) > 0,
      `Expected ${evals[i].name} (${evals[i].res.score}) > ${evals[i - 1].name} (${evals[i - 1].res.score})`,
    );
  }
});

test('distinguishes kickers, chooses best 5 of 7, and detects exact ties', () => {
  // Board plays a better kicker than hole cards -> exact tie
  const board = ['As', 'Kd', 'Qc', 'Jh', '9s'];
  const tieA = evaluateBestHand(['4c', '2d', ...board]);
  const tieB = evaluateBestHand(['5h', '3c', ...board]);
  assert.equal(compareHands(tieA, tieB), 0);

  // Pair of Aces with King kicker beats Pair of Aces with Queen kicker
  const ak = evaluateBestHand(['As', 'Kh', 'Ad', '8c', '5s', '3d', '2h']);
  const aq = evaluateBestHand(['Ac', 'Qh', 'Ah', '8d', '5c', '3s', '2d']);
  assert.ok(compareHands(ak, aq) > 0);

  // Three pairs on 7 cards picks top two pairs + highest remaining kicker
  const threePair = evaluateBestHand(['Ks', 'Kd', 'Qs', 'Qd', 'Js', 'Jd', '2c']);
  assert.equal(threePair.categoryName, 'two_pair');
  assert.deepEqual(threePair.tiebreakers, [13, 12, 11]);

  // Wheel straight loses to 6-high straight
  const wheel = evaluateBestHand(['As', '2d', '3c', '4h', '5s']);
  const sixHigh = evaluateBestHand(['2s', '3d', '4c', '5h', '6s']);
  assert.ok(compareHands(sixHigh, wheel) > 0);
  assert.deepEqual(wheel.bestFive, ['5s', '4h', '3c', '2d', 'As']);

  // Duplicate cards rejected
  assert.throws(() => evaluateBestHand(['As', 'As', 'Kd', 'Qc', 'Jh']), /Duplicate/);
});
