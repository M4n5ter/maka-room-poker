import type { ChipDragFrame } from '../engine/datagram.ts';
import type { PokerSeatView, PublicSeatView } from '../engine/table.ts';

export interface CanvasSizeLike {
  width: number;
  height: number;
}

export interface Canvas2DLike {
  save(): void;
  restore(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, start: number, end: number, ccw?: boolean): void;
  ellipse?(
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number,
    start: number,
    end: number,
    ccw?: boolean,
  ): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  setLineDash?(segments: number[]): void;
  createRadialGradient?(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): {
    addColorStop(offset: number, color: string): void;
  };
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  shadowColor?: string;
  shadowBlur?: number;
}

export interface TableRenderScene {
  view: PokerSeatView | null;
  ghostDrags: ReadonlyArray<ChipDragFrame & { updatedAt: number }>;
  pulsePhase: number;
  watermark?: string;
}

export interface SeatAnchor {
  seatIdx: number;
  nx: number;
  ny: number;
  betNx: number;
  betNy: number;
  cardNx: number;
  cardNy: number;
}

const SEAT_ANGLES_DEG: Record<number, number[]> = {
  2: [90, 270],
  3: [90, 220, 320],
  4: [90, 180, 270, 0],
  5: [90, 162, 234, 306, 18],
  6: [90, 150, 210, 270, 330, 30],
  7: [90, 142, 194, 246, 294, 346, 38],
  8: [90, 138, 180, 222, 270, 318, 0, 42],
};

export function computeSeatAnchors(maxSeats: number, perspectiveSeatIdx: number | null): SeatAnchor[] {
  const count = Math.max(2, Math.min(8, maxSeats));
  const angles = SEAT_ANGLES_DEG[count] ?? SEAT_ANGLES_DEG[8];
  const anchorOffset = perspectiveSeatIdx !== null && perspectiveSeatIdx >= 0 ? perspectiveSeatIdx : 0;
  const result: SeatAnchor[] = [];

  for (let visualPos = 0; visualPos < count; visualPos++) {
    const seatIdx = (anchorOffset + visualPos) % count;
    const rad = (angles[visualPos] * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const nx = 0.5 + cos * 0.415;
    const ny = 0.5 + sin * 0.395;
    const cardNx = 0.5 + cos * 0.315;
    const cardNy = 0.5 + sin * 0.285;
    const betNx = 0.5 + cos * 0.22;
    const betNy = 0.5 + sin * 0.195;
    result.push({ seatIdx, nx, ny, cardNx, cardNy, betNx, betNy });
  }

  return result;
}

function drawRoundedRectPath(ctx: Canvas2DLike, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawOvalPath(ctx: Canvas2DLike, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  if (typeof ctx.ellipse === 'function') {
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  } else {
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = cx + Math.cos(a) * rx;
      const py = cy + Math.sin(a) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}

const SUIT_GLYPH: Record<string, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

function isRedSuit(suit: string): boolean {
  return suit === 'h' || suit === 'd';
}

function formatRankLabel(rankChar: string): string {
  return rankChar === 'T' ? '10' : rankChar;
}

function drawPlayingCard(
  ctx: Canvas2DLike,
  cx: number,
  cy: number,
  w: number,
  h: number,
  code: string | null,
  highlighted: boolean,
  dimmed: boolean,
): void {
  const x = cx - w / 2;
  const y = cy - h / 2;

  ctx.save();
  ctx.globalAlpha = dimmed ? 0.42 : 1;

  if (ctx.shadowColor !== undefined) {
    ctx.shadowColor = highlighted ? 'rgba(240, 196, 108, 0.55)' : 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = highlighted ? 14 : 8;
  }

  drawRoundedRectPath(ctx, x, y, w, h, Math.max(4, w * 0.12));

  if (!code) {
    ctx.fillStyle = '#172840';
    ctx.fill();
    if (ctx.shadowBlur !== undefined) ctx.shadowBlur = 0;
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(214, 179, 106, 0.58)';
    ctx.stroke();

    drawRoundedRectPath(ctx, x + 3.5, y + 3.5, w - 7, h - 7, Math.max(2, w * 0.08));
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(214, 179, 106, 0.34)';
    ctx.stroke();

    const dr = Math.min(w, h) * 0.16;
    ctx.beginPath();
    ctx.moveTo(cx, cy - dr);
    ctx.lineTo(cx + dr * 0.78, cy);
    ctx.lineTo(cx, cy + dr);
    ctx.lineTo(cx - dr * 0.78, cy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(214, 179, 106, 0.25)';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#faf8f3';
  ctx.fill();
  if (ctx.shadowBlur !== undefined) ctx.shadowBlur = 0;
  ctx.lineWidth = highlighted ? 2.2 : 1;
  ctx.strokeStyle = highlighted ? '#f0c46c' : 'rgba(15, 23, 32, 0.28)';
  ctx.stroke();

  const rank = formatRankLabel(code[0] ?? '?');
  const suitChar = code[1] ?? 's';
  const glyph = SUIT_GLYPH[suitChar] ?? '♠';
  const ink = isRedSuit(suitChar) ? '#cf3038' : '#161c24';

  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${Math.round(h * 0.23)}px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
  ctx.fillText(rank, x + w * 0.11, y + h * 0.08);

  ctx.font = `600 ${Math.round(h * 0.19)}px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
  ctx.fillText(glyph, x + w * 0.12, y + h * 0.31);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(h * 0.42)}px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
  ctx.fillText(glyph, cx + w * 0.06, cy + h * 0.11);

  ctx.restore();
}

function drawEmptyCardSlot(ctx: Canvas2DLike, cx: number, cy: number, w: number, h: number): void {
  ctx.save();
  drawRoundedRectPath(ctx, cx - w / 2, cy - h / 2, w, h, Math.max(4, w * 0.12));
  ctx.fillStyle = 'rgba(7, 26, 20, 0.35)';
  ctx.fill();
  ctx.setLineDash?.([4, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(210, 184, 128, 0.22)';
  ctx.stroke();
  ctx.setLineDash?.([]);
  ctx.restore();
}

const CHIP_DENOMS: Array<{ value: number; fill: string; trim: string }> = [
  { value: 500, fill: '#b8862b', trim: '#f8e3b0' },
  { value: 100, fill: '#1c232d', trim: '#d9c087' },
  { value: 25, fill: '#1b7a53', trim: '#c7f2dc' },
  { value: 10, fill: '#2259a8', trim: '#c6defc' },
  { value: 5, fill: '#b83238', trim: '#fbd0d2' },
  { value: 1, fill: '#e6e2d8', trim: '#8b8373' },
];

function drawChipStack(
  ctx: Canvas2DLike,
  cx: number,
  cy: number,
  amount: number,
  radius: number,
  alpha = 1,
): void {
  if (amount <= 0) return;
  let remaining = amount;
  const chips: Array<{ fill: string; trim: string }> = [];
  for (const denom of CHIP_DENOMS) {
    while (remaining >= denom.value && chips.length < 7) {
      chips.push({ fill: denom.fill, trim: denom.trim });
      remaining -= denom.value;
    }
    if (chips.length >= 7) break;
  }
  if (chips.length === 0) {
    chips.push(CHIP_DENOMS[CHIP_DENOMS.length - 1]);
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < chips.length; i++) {
    const y = cy - i * 3;
    const chip = chips[i];
    ctx.beginPath();
    ctx.arc(cx, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = chip.fill;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = chip.trim;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, y, radius * 0.56, 0, Math.PI * 2);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.stroke();
  }
  ctx.restore();
}

function drawDealerButton(ctx: Canvas2DLike, cx: number, cy: number, label: string, fill: string, ink: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 0.5);
  ctx.restore();
}

export function drawPokerTable(ctx: Canvas2DLike, size: CanvasSizeLike, scene: TableRenderScene): void {
  const width = size.width;
  const height = size.height;
  if (width <= 0 || height <= 0) return;
  ctx.clearRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;

  if (typeof ctx.createRadialGradient === 'function') {
    const bgGrad = ctx.createRadialGradient(
      cx,
      cy * 0.92,
      Math.min(width, height) * 0.08,
      cx,
      cy,
      Math.max(width, height) * 0.72,
    );
    bgGrad.addColorStop(0, '#132220');
    bgGrad.addColorStop(0.55, '#0c1116');
    bgGrad.addColorStop(1, '#080b0f');
    ctx.fillStyle = bgGrad;
  } else {
    ctx.fillStyle = '#0a0e13';
  }
  ctx.fillRect(0, 0, width, height);

  const outerRx = Math.min(width * 0.41, height * 0.66);
  const outerRy = Math.min(height * 0.36, outerRx * 0.6);

  ctx.save();
  if (ctx.shadowColor !== undefined) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = 32;
  }
  drawOvalPath(ctx, cx, cy, outerRx + 18, outerRy + 18);
  ctx.fillStyle = '#251a14';
  ctx.fill();
  if (ctx.shadowBlur !== undefined) ctx.shadowBlur = 0;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(204, 166, 98, 0.34)';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  drawOvalPath(ctx, cx, cy, outerRx + 5, outerRy + 5);
  ctx.fillStyle = '#15100d';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(218, 184, 118, 0.25)';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  drawOvalPath(ctx, cx, cy, outerRx, outerRy);
  if (typeof ctx.createRadialGradient === 'function') {
    const feltGrad = ctx.createRadialGradient(cx, cy - outerRy * 0.18, outerRy * 0.1, cx, cy, outerRx * 1.05);
    feltGrad.addColorStop(0, '#196249');
    feltGrad.addColorStop(0.58, '#104433');
    feltGrad.addColorStop(1, '#0a2b20');
    ctx.fillStyle = feltGrad;
  } else {
    ctx.fillStyle = '#114736';
  }
  ctx.fill();

  drawOvalPath(ctx, cx, cy, outerRx * 0.84, outerRy * 0.78);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(220, 192, 134, 0.16)';
  ctx.stroke();
  ctx.restore();

  const view = scene.view;

  ctx.save();
  ctx.fillStyle = 'rgba(224, 202, 152, 0.16)';
  ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const baseWatermark = scene.watermark ?? "NO-LIMIT TEXAS HOLD'EM";
  const blindText = view ? `${baseWatermark}  ·  ${view.blinds.smallBlind}/${view.blinds.bigBlind}` : baseWatermark;
  ctx.fillText(blindText, cx, cy - outerRy * 0.44);
  ctx.restore();

  const cardW = Math.max(36, Math.min(56, outerRx * 0.17));
  const cardH = cardW * 1.4;
  const cardGap = Math.max(6, cardW * 0.16);
  const totalBoardW = cardW * 5 + cardGap * 4;
  const startBoardX = cx - totalBoardW / 2 + cardW / 2;
  const boardY = cy - cardH * 0.06;

  const winningCardSet = new Set<string>();
  if (view?.phase === 'showdown' && view.lastResult && !view.lastResult.endedByFold) {
    for (const w of view.lastResult.winners) {
      if (w.hand?.bestFive) {
        for (const c of w.hand.bestFive) winningCardSet.add(c);
      }
    }
  }

  for (let i = 0; i < 5; i++) {
    const x = startBoardX + i * (cardW + cardGap);
    const code = view?.communityCards[i] ?? null;
    if (code) {
      drawPlayingCard(ctx, x, boardY, cardW, cardH, code, winningCardSet.has(code), false);
    } else {
      drawEmptyCardSlot(ctx, x, boardY, cardW, cardH);
    }
  }

  if (view && view.potTotal > 0) {
    const potY = boardY + cardH * 0.72;
    drawChipStack(ctx, cx - 44, potY + 2, view.potTotal, 9, 1);

    ctx.save();
    drawRoundedRectPath(ctx, cx - 28, potY - 12, 86, 24, 12);
    ctx.fillStyle = 'rgba(8, 16, 14, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(232, 198, 126, 0.38)';
    ctx.stroke();
    ctx.fillStyle = '#f5dc9f';
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`$${view.potTotal.toLocaleString()}`, cx + 15, potY);
    ctx.restore();
  }

  if (view) {
    const anchors = computeSeatAnchors(view.maxSeats, view.mySeatIdx);
    const anchorBySeat = new Map<number, SeatAnchor>();
    for (const a of anchors) anchorBySeat.set(a.seatIdx, a);

    const pulse = 0.55 + 0.45 * Math.sin(scene.pulsePhase);

    for (const anchor of anchors) {
      const seat: PublicSeatView | null = view.seats[anchor.seatIdx] ?? null;
      if (!seat) continue;

      const sx = anchor.nx * width;
      const sy = anchor.ny * height;
      const cardCx = anchor.cardNx * width;
      const cardCy = anchor.cardNy * height;
      const betCx = anchor.betNx * width;
      const betCy = anchor.betNy * height;

      if (seat.isActing) {
        ctx.save();
        drawRoundedRectPath(ctx, sx - 64, sy - 27, 128, 54, 15);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = `rgba(245, 200, 102, ${(0.45 + pulse * 0.5).toFixed(2)})`;
        if (ctx.shadowColor !== undefined) {
          ctx.shadowColor = 'rgba(245, 200, 102, 0.65)';
          ctx.shadowBlur = 14 + pulse * 8;
        }
        ctx.stroke();
        ctx.restore();
      }

      if (seat.cardCount > 0) {
        const hw = seat.isSelf ? Math.min(46, cardW * 0.92) : Math.min(34, cardW * 0.68);
        const hh = hw * 1.4;
        const spread = hw * 0.58;
        for (let ci = 0; ci < seat.cardCount; ci++) {
          const offset = (ci - (seat.cardCount - 1) / 2) * spread;
          const code = seat.holeCards?.[ci] ?? null;
          const isWinCard = Boolean(code && winningCardSet.has(code));
          drawPlayingCard(ctx, cardCx + offset, cardCy, hw, hh, code, isWinCard, seat.folded);
        }
      }

      if (seat.streetBet > 0) {
        drawChipStack(ctx, betCx - 16, betCy, seat.streetBet, 7, 0.96);
        ctx.save();
        ctx.fillStyle = 'rgba(10, 18, 16, 0.78)';
        drawRoundedRectPath(ctx, betCx - 4, betCy - 9, 44, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#eef5f0';
        ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`$${seat.streetBet}`, betCx + 18, betCy + 0.5);
        ctx.restore();
      }

      if (seat.isDealer) {
        drawDealerButton(ctx, betCx - 30, betCy - 14, 'D', '#f8f5ec', '#15191f');
      } else if (seat.isSmallBlind) {
        drawDealerButton(ctx, betCx - 30, betCy - 14, 'SB', '#2c6fb8', '#f5f8fc');
      } else if (seat.isBigBlind) {
        drawDealerButton(ctx, betCx - 30, betCy - 14, 'BB', '#b8762c', '#fff7eb');
      }
    }

    for (const ghost of scene.ghostDrags) {
      if (!ghost.dragging) continue;
      const gx = ghost.x * width;
      const gy = ghost.y * height;
      const origin = anchorBySeat.get(ghost.seatIdx);

      ctx.save();
      if (origin) {
        ctx.beginPath();
        ctx.moveTo(origin.nx * width, origin.ny * height);
        ctx.lineTo(gx, gy);
        ctx.setLineDash?.([6, 5]);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(245, 206, 120, 0.55)';
        ctx.stroke();
        ctx.setLineDash?.([]);
      }

      ctx.beginPath();
      ctx.arc(gx, gy, 18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 206, 120, 0.16)';
      ctx.fill();
      drawChipStack(ctx, gx, gy, Math.max(10, ghost.amount), 9, 0.85);

      if (ghost.amount > 0) {
        drawRoundedRectPath(ctx, gx + 14, gy - 11, 58, 22, 11);
        ctx.fillStyle = 'rgba(18, 24, 30, 0.88)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(245, 206, 120, 0.65)';
        ctx.stroke();
        ctx.fillStyle = '#fae1a5';
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`$${ghost.amount}`, gx + 43, gy);
      }
      ctx.restore();
    }
  }
}
