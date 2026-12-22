export const CHIP_DRAG_DATAGRAM_VERSION = 1;
export const CHIP_DRAG_DATAGRAM_BYTES = 15;
export const MAX_POKER_SEATS = 8;

export interface ChipDragFrame {
  version: number;
  seatIdx: number;
  x: number;
  y: number;
  amount: number;
  dragging: boolean;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

// Binary layout (15 bytes, little-endian):
// [version:u8, seatIdx:u8, x:f32le, y:f32le, amount:u32le, dragging:u8]
export function encodeChipDragDatagram(frame: Omit<ChipDragFrame, 'version'> & { version?: number }): Uint8Array {
  if (!Number.isInteger(frame.seatIdx) || frame.seatIdx < 0 || frame.seatIdx >= MAX_POKER_SEATS) {
    throw new Error(`seatIdx out of range: ${frame.seatIdx}`);
  }
  const amount = Math.max(0, Math.min(0xffffffff, Math.floor(Number.isFinite(frame.amount) ? frame.amount : 0)));
  const bytes = new Uint8Array(CHIP_DRAG_DATAGRAM_BYTES);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  view.setUint8(0, frame.version ?? CHIP_DRAG_DATAGRAM_VERSION);
  view.setUint8(1, frame.seatIdx);
  view.setFloat32(2, clamp01(frame.x), true);
  view.setFloat32(6, clamp01(frame.y), true);
  view.setUint32(10, amount, true);
  view.setUint8(14, frame.dragging ? 1 : 0);
  return bytes;
}

export function decodeChipDragDatagram(bytes: Uint8Array): ChipDragFrame | null {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== CHIP_DRAG_DATAGRAM_BYTES) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint8(0);
  if (version !== CHIP_DRAG_DATAGRAM_VERSION) {
    return null;
  }
  const seatIdx = view.getUint8(1);
  if (seatIdx >= MAX_POKER_SEATS) {
    return null;
  }
  const x = view.getFloat32(2, true);
  const y = view.getFloat32(6, true);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const amount = view.getUint32(10, true);
  const draggingByte = view.getUint8(14);
  if (draggingByte !== 0 && draggingByte !== 1) {
    return null;
  }
  return {
    version,
    seatIdx,
    x: clamp01(x),
    y: clamp01(y),
    amount,
    dragging: draggingByte === 1,
  };
}
