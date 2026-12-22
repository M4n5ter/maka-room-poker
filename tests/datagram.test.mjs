import assert from 'node:assert/strict';
import test from 'node:test';
import pokerSpace, {
  CHIP_DRAG_DATAGRAM_BYTES,
  CHIP_DRAG_DATAGRAM_VERSION,
  decodeChipDragDatagram,
  encodeChipDragDatagram,
} from '../dist/room.host.js';

test('encodes and decodes 15-byte chip drag datagrams with exact little-endian layout', () => {
  const bytes = encodeChipDragDatagram({
    seatIdx: 5,
    x: 0.375,
    y: 0.625,
    amount: 420,
    dragging: true,
  });

  assert.equal(bytes.byteLength, CHIP_DRAG_DATAGRAM_BYTES);
  assert.equal(bytes.byteLength, 15);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(dv.getUint8(0), CHIP_DRAG_DATAGRAM_VERSION);
  assert.equal(dv.getUint8(1), 5);
  assert.equal(dv.getFloat32(2, true), 0.375);
  assert.equal(dv.getFloat32(6, true), 0.625);
  assert.equal(dv.getUint32(10, true), 420);
  assert.equal(dv.getUint8(14), 1);

  assert.deepEqual(decodeChipDragDatagram(bytes), {
    version: 1,
    seatIdx: 5,
    x: 0.375,
    y: 0.625,
    amount: 420,
    dragging: true,
  });
});

test('decodes Uint8Array.subarray with non-zero byteOffset accurately', () => {
  const encoded = encodeChipDragDatagram({
    seatIdx: 3,
    x: 0.25,
    y: 0.75,
    amount: 1350,
    dragging: true,
  });
  const backing = new Uint8Array(24);
  backing.fill(0xee);
  backing.set(encoded, 5);
  const slice = backing.subarray(5, 5 + CHIP_DRAG_DATAGRAM_BYTES);
  assert.equal(slice.byteOffset, 5);
  assert.equal(slice.byteLength, 15);

  const decoded = decodeChipDragDatagram(slice);
  assert.deepEqual(decoded, {
    version: 1,
    seatIdx: 3,
    x: 0.25,
    y: 0.75,
    amount: 1350,
    dragging: true,
  });
});

test('rejects malformed or out-of-range datagram frames', () => {
  assert.equal(decodeChipDragDatagram(new Uint8Array(14)), null);
  assert.equal(decodeChipDragDatagram(new Uint8Array(16)), null);

  const badVer = encodeChipDragDatagram({ seatIdx: 0, x: 0.5, y: 0.5, amount: 10, dragging: false });
  badVer[0] = 2;
  assert.equal(decodeChipDragDatagram(badVer), null);

  const badSeat = encodeChipDragDatagram({ seatIdx: 0, x: 0.5, y: 0.5, amount: 10, dragging: false });
  badSeat[1] = 8;
  assert.equal(decodeChipDragDatagram(badSeat), null);

  const badFlag = encodeChipDragDatagram({ seatIdx: 0, x: 0.5, y: 0.5, amount: 10, dragging: false });
  badFlag[14] = 2;
  assert.equal(decodeChipDragDatagram(badFlag), null);

  const nanCoord = encodeChipDragDatagram({ seatIdx: 0, x: 0.5, y: 0.5, amount: 10, dragging: true });
  new DataView(nanCoord.buffer).setFloat32(2, Number.NaN, true);
  assert.equal(decodeChipDragDatagram(nanCoord), null);
});

test('SpaceHostRuntime datagram uses real ctx.sendDatagram(string[], bytes), includes spectators, and clamps spoofed frames', () => {
  const runtime = pokerSpace.createRuntime({
    roomId: 'room-1',
    spaceId: 'poker',
    config: { startingStack: 500, smallBlind: 10, bigBlind: 20 },
  });
  const alice = { seatId: 's-alice', actorId: 'a-alice', memberId: 'm-alice', displayName: 'Alice', kind: 'human' };
  const bob = { seatId: 's-bob', actorId: 'a-bob', memberId: 'm-bob', displayName: 'Bob', kind: 'agent' };
  const spectator = { seatId: 's-spec', actorId: 'a-spec', memberId: 'm-spec', displayName: 'Spec', kind: 'human' };

  runtime.join(alice);
  runtime.join(bob);
  runtime.join(spectator);

  assert.equal(runtime.act('s-alice', { action: 'sit_down', params: { seatIdx: 2 } }).reply.ok, true);
  assert.equal(runtime.act('s-bob', { action: 'sit_down', params: { seatIdx: 5 } }).reply.ok, true);

  // Spectator datagram is silently dropped.
  const specPackets = runtime.datagram(
    's-spec',
    encodeChipDragDatagram({ seatIdx: 2, x: 0.4, y: 0.4, amount: 100, dragging: true }),
  );
  assert.equal(specPackets.length, 0);

  // Alice spoofs Bob's seatIdx (5) and inflates amount (99999 > 500 stack).
  const packets = runtime.datagram(
    's-alice',
    encodeChipDragDatagram({ seatIdx: 5, x: 0.5, y: 0.5, amount: 99999, dragging: true }),
  );
  assert.equal(packets.length, 1);
  assert.ok(Array.isArray(packets[0].recipients), 'recipients must be string[] (never a raw string)');
  assert.deepEqual([...packets[0].recipients].sort(), ['s-bob', 's-spec']);

  const decoded = decodeChipDragDatagram(packets[0].bytes);
  assert.deepEqual(decoded, {
    version: 1,
    seatIdx: 2,
    x: 0.5,
    y: 0.5,
    amount: 500,
    dragging: true,
  });
});
