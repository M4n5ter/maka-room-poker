export interface MeshGeometry {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
}

export function buildSphereMesh(latBands = 14, lonBands = 20): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let lat = 0; lat <= latBands; lat++) {
    const theta = (lat * Math.PI) / latBands;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    for (let lon = 0; lon <= lonBands; lon++) {
      const phi = (lon * 2 * Math.PI) / lonBands;
      const x = Math.cos(phi) * sinT;
      const y = cosT;
      const z = Math.sin(phi) * sinT;
      positions.push(x, y, z);
      normals.push(x, y, z);
      uvs.push(lon / lonBands, lat / latBands);
    }
  }

  const stride = lonBands + 1;
  for (let lat = 0; lat < latBands; lat++) {
    for (let lon = 0; lon < lonBands; lon++) {
      const a = lat * stride + lon;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function buildCapsuleMesh(hemiRings = 6, segs = 16, halfCylinder = 0.25): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const capRadius = 0.5 - halfCylinder;

  const rings: Array<{ y: number; r: number; ny: number; nr: number; v: number }> = [];
  for (let i = 0; i <= hemiRings; i++) {
    const t = (i / hemiRings) * (Math.PI * 0.5);
    rings.push({
      y: halfCylinder + Math.cos(t) * capRadius,
      r: Math.sin(t),
      ny: Math.cos(t),
      nr: Math.sin(t),
      v: (i / hemiRings) * 0.3,
    });
  }
  for (let i = 0; i <= hemiRings; i++) {
    const t = Math.PI * 0.5 + (i / hemiRings) * (Math.PI * 0.5);
    rings.push({
      y: -halfCylinder + Math.cos(t) * capRadius,
      r: Math.sin(t),
      ny: Math.cos(t),
      nr: Math.sin(t),
      v: 0.7 + (i / hemiRings) * 0.3,
    });
  }

  for (const ring of rings) {
    for (let s = 0; s <= segs; s++) {
      const phi = (s / segs) * Math.PI * 2;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      positions.push(cp * ring.r, ring.y, sp * ring.r);
      normals.push(cp * ring.nr, ring.ny, sp * ring.nr);
      uvs.push(s / segs, ring.v);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function buildCylinderMesh(segs = 24): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const phi = (i / segs) * Math.PI * 2;
    const x = Math.cos(phi);
    const z = Math.sin(phi);
    positions.push(x, 0.5, z, x, -0.5, z);
    normals.push(x, 0, z, x, 0, z);
    uvs.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const topCenter = positions.length / 3;
  positions.push(0, 0.5, 0);
  normals.push(0, 1, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i <= segs; i++) {
    const phi = (i / segs) * Math.PI * 2;
    const x = Math.cos(phi);
    const z = Math.sin(phi);
    positions.push(x, 0.5, z);
    normals.push(0, 1, 0);
    uvs.push(0.5 + x * 0.5, 0.5 + z * 0.5);
  }
  for (let i = 0; i < segs; i++) {
    indices.push(topCenter, topCenter + 1 + i + 1, topCenter + 1 + i);
  }

  const botCenter = positions.length / 3;
  positions.push(0, -0.5, 0);
  normals.push(0, -1, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i <= segs; i++) {
    const phi = (i / segs) * Math.PI * 2;
    const x = Math.cos(phi);
    const z = Math.sin(phi);
    positions.push(x, -0.5, z);
    normals.push(0, -1, 0);
    uvs.push(0.5 + x * 0.5, 0.5 + z * 0.5);
  }
  for (let i = 0; i < segs; i++) {
    indices.push(botCenter, botCenter + 1 + i, botCenter + 1 + i + 1);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function buildBoxMesh(): MeshGeometry {
  const faces: Array<{ n: [number, number, number]; v: Array<[number, number, number, number, number]> }> = [
    {
      n: [0, 1, 0],
      v: [
        [-0.5, 0.5, -0.5, 0, 0],
        [-0.5, 0.5, 0.5, 0, 1],
        [0.5, 0.5, 0.5, 1, 1],
        [0.5, 0.5, -0.5, 1, 0],
      ],
    },
    {
      n: [0, -1, 0],
      v: [
        [-0.5, -0.5, 0.5, 0, 0],
        [-0.5, -0.5, -0.5, 0, 1],
        [0.5, -0.5, -0.5, 1, 1],
        [0.5, -0.5, 0.5, 1, 0],
      ],
    },
    {
      n: [0, 0, 1],
      v: [
        [-0.5, 0.5, 0.5, 0, 0],
        [-0.5, -0.5, 0.5, 0, 1],
        [0.5, -0.5, 0.5, 1, 1],
        [0.5, 0.5, 0.5, 1, 0],
      ],
    },
    {
      n: [0, 0, -1],
      v: [
        [0.5, 0.5, -0.5, 0, 0],
        [0.5, -0.5, -0.5, 0, 1],
        [-0.5, -0.5, -0.5, 1, 1],
        [-0.5, 0.5, -0.5, 1, 0],
      ],
    },
    {
      n: [1, 0, 0],
      v: [
        [0.5, 0.5, 0.5, 0, 0],
        [0.5, -0.5, 0.5, 0, 1],
        [0.5, -0.5, -0.5, 1, 1],
        [0.5, 0.5, -0.5, 1, 0],
      ],
    },
    {
      n: [-1, 0, 0],
      v: [
        [-0.5, 0.5, -0.5, 0, 0],
        [-0.5, -0.5, -0.5, 0, 1],
        [-0.5, -0.5, 0.5, 1, 1],
        [-0.5, 0.5, 0.5, 1, 0],
      ],
    },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let f = 0; f < faces.length; f++) {
    const face = faces[f]!;
    const base = f * 4;
    for (const [x, y, z, u, v] of face.v) {
      positions.push(x, y, z);
      normals.push(face.n[0], face.n[1], face.n[2]);
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function buildOvalRailMesh(rx: number, rz: number, tubeR = 0.24, majorSegs = 64, minorSegs = 14): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= majorSegs; i++) {
    const u = (i / majorSegs) * Math.PI * 2;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    const cx = cu * rx;
    const cz = su * rz;

    let ox = cu / rx;
    let oz = su / rz;
    const olen = Math.hypot(ox, oz) || 1;
    ox /= olen;
    oz /= olen;

    for (let j = 0; j <= minorSegs; j++) {
      const v = (j / minorSegs) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const nx = ox * cv;
      const ny = sv;
      const nz = oz * cv;
      positions.push(cx + nx * tubeR, ny * tubeR * 0.85, cz + nz * tubeR);
      normals.push(nx, ny, nz);
      uvs.push(i / majorSegs, j / minorSegs);
    }
  }

  const stride = minorSegs + 1;
  for (let i = 0; i < majorSegs; i++) {
    for (let j = 0; j < minorSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function buildVisorBrimMesh(segs = 18): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const innerR = 0.72;
  const outerR = 1.48;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = -Math.PI * 0.44 + t * Math.PI * 0.88;
    const sx = Math.sin(ang);
    const cz = Math.cos(ang);
    positions.push(sx * innerR, 0.04, cz * innerR);
    normals.push(0, 1, 0);
    uvs.push(t, 0);

    positions.push(sx * outerR, -0.18, cz * outerR);
    normals.push(0, 0.96, 0.25);
    uvs.push(t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export const CARD_ATLAS_COLS = 13;
export const CARD_ATLAS_ROWS = 5;
export const CARD_ATLAS_CELL_W = 304;
export const CARD_ATLAS_CELL_H = 426;

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS: Array<{ code: 's' | 'h' | 'd' | 'c'; color: string }> = [
  { code: 's', color: '#0f172a' },
  { code: 'h', color: '#dc2626' },
  { code: 'd', color: '#dc2626' },
  { code: 'c', color: '#0f172a' },
];

export function cardCodeToAtlasCell(code: string | null): { col: number; row: number } {
  if (!code || code.length < 2) return { col: 0, row: 4 };
  const rankIdx = RANKS.indexOf(code[0]!.toUpperCase());
  const suitIdx = SUITS.findIndex((s) => s.code === code[1]!.toLowerCase());
  if (rankIdx < 0 || suitIdx < 0) return { col: 0, row: 4 };
  return { col: rankIdx, row: suitIdx };
}

function drawSuitPip(
  ctx: CanvasRenderingContext2D,
  suit: 's' | 'h' | 'd' | 'c',
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const s = size * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;

  if (suit === 'd') {
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.02);
    ctx.quadraticCurveTo(s * 0.42, -s * 0.34, s * 0.88, 0);
    ctx.quadraticCurveTo(s * 0.42, s * 0.34, 0, s * 1.02);
    ctx.quadraticCurveTo(-s * 0.42, s * 0.34, -s * 0.88, 0);
    ctx.quadraticCurveTo(-s * 0.42, -s * 0.34, 0, -s * 1.02);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 'h') {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.96);
    ctx.bezierCurveTo(-s * 1.08, s * 0.3, -s * 1.12, -s * 0.62, -s * 0.5, -s * 0.88);
    ctx.bezierCurveTo(-s * 0.16, -s * 1.02, 0, -s * 0.72, 0, -s * 0.46);
    ctx.bezierCurveTo(0, -s * 0.72, s * 0.16, -s * 1.02, s * 0.5, -s * 0.88);
    ctx.bezierCurveTo(s * 1.12, -s * 0.62, s * 1.08, s * 0.3, 0, s * 0.96);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 's') {
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.02);
    ctx.bezierCurveTo(s * 0.24, -s * 0.68, s * 1.06, -s * 0.12, s * 0.94, s * 0.36);
    ctx.bezierCurveTo(s * 0.84, s * 0.72, s * 0.34, s * 0.74, s * 0.12, s * 0.46);
    ctx.lineTo(s * 0.34, s * 0.98);
    ctx.lineTo(-s * 0.34, s * 0.98);
    ctx.lineTo(-s * 0.12, s * 0.46);
    ctx.bezierCurveTo(-s * 0.34, s * 0.74, -s * 0.84, s * 0.72, -s * 0.94, s * 0.36);
    ctx.bezierCurveTo(-s * 1.06, -s * 0.12, -s * 0.24, -s * 0.68, 0, -s * 1.02);
    ctx.closePath();
    ctx.fill();
  } else {
    // Bold 3-lobe club silhouette: separate beginPath per lobe to avoid inter-arc chords
    const r = s * 0.44;
    const lobes: Array<[number, number, number]> = [
      [0, -s * 0.44, r],
      [-s * 0.47, s * 0.16, r],
      [s * 0.47, s * 0.16, r],
      [0, s * 0.04, s * 0.26],
    ];
    for (const [lx, ly, lr] of lobes) {
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(-s * 0.16, s * 0.16);
    ctx.lineTo(s * 0.16, s * 0.16);
    ctx.lineTo(s * 0.34, s * 0.98);
    ctx.lineTo(-s * 0.34, s * 0.98);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function buildCardAtlasCanvas(): HTMLCanvasElement {
  const cellW = CARD_ATLAS_CELL_W;
  const cellH = CARD_ATLAS_CELL_H;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_ATLAS_COLS * cellW;
  canvas.height = CARD_ATLAS_ROWS * cellH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  function roundedRectPath(x: number, y: number, w: number, h: number, r: number) {
    ctx!.beginPath();
    ctx!.moveTo(x + r, y);
    ctx!.arcTo(x + w, y, x + w, y + h, r);
    ctx!.arcTo(x + w, y + h, x, y + h, r);
    ctx!.arcTo(x, y + h, x, y, r);
    ctx!.arcTo(x, y, x + w, y, r);
    ctx!.closePath();
  }

  // Broadcast Jumbo-Index faces: pure bright white + bold crisp border + huge rank & vector suit
  for (let row = 0; row < 4; row++) {
    const suit = SUITS[row]!;
    for (let col = 0; col < 13; col++) {
      const rankLabel = RANKS[col] === 'T' ? '10' : RANKS[col]!;
      const x = col * cellW;
      const y = row * cellH;

      // Full-cell bleed fill prevents mipmap seam artifacts around card perimeter
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, cellW, cellH);

      ctx.fillStyle = '#ffffff';
      roundedRectPath(x + 7, y + 7, cellW - 14, cellH - 14, 24);
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 7;
      roundedRectPath(x + 7, y + 7, cellW - 14, cellH - 14, 24);
      ctx.stroke();

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      roundedRectPath(x + 15, y + 15, cellW - 30, cellH - 30, 18);
      ctx.stroke();

      // Huge bold top rank (occupies ~50-60% of card width for instant readability at 36px)
      ctx.save();
      ctx.fillStyle = suit.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (rankLabel === '10') {
        ctx.translate(x + cellW * 0.5, y + cellH * 0.29);
        ctx.scale(0.84, 1.0);
        ctx.font = '900 182px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
        ctx.fillText('10', 0, 0);
      } else {
        ctx.font = '900 198px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
        ctx.fillText(rankLabel, x + cellW * 0.5, y + cellH * 0.29);
      }
      ctx.restore();

      // Huge crisp vector suit symbol in lower half
      drawSuitPip(ctx, suit.code, x + cellW * 0.5, y + cellH * 0.71, 172, suit.color);
    }
  }

  // Row 4, Col 0: high-res ornate navy & gold card back
  {
    const x = 0;
    const y = 4 * cellH;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y, cellW, cellH);

    ctx.fillStyle = '#f8fafc';
    roundedRectPath(x + 7, y + 7, cellW - 14, cellH - 14, 24);
    ctx.fill();

    const grad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
    grad.addColorStop(0, '#1d3c7a');
    grad.addColorStop(1, '#0f214b');
    ctx.fillStyle = grad;
    roundedRectPath(x + 22, y + 22, cellW - 44, cellH - 44, 16);
    ctx.fill();

    ctx.strokeStyle = '#f0c45e';
    ctx.lineWidth = 5;
    roundedRectPath(x + 34, y + 34, cellW - 68, cellH - 68, 12);
    ctx.stroke();

    ctx.fillStyle = 'rgba(240, 196, 94, 0.34)';
    for (let gx = x + 64; gx <= x + cellW - 64; gx += 44) {
      for (let gy = y + 68; gy <= y + cellH - 68; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, gy - 14);
        ctx.lineTo(gx + 14, gy);
        ctx.lineTo(gx, gy + 14);
        ctx.lineTo(gx - 14, gy);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.fillStyle = '#fde08d';
    ctx.beginPath();
    const cx = x + cellW * 0.5;
    const cy = y + cellH * 0.5;
    ctx.moveTo(cx, cy - 44);
    ctx.quadraticCurveTo(cx + 10, cy - 10, cx + 44, cy);
    ctx.quadraticCurveTo(cx + 10, cy + 10, cx, cy + 44);
    ctx.quadraticCurveTo(cx - 10, cy + 10, cx - 44, cy);
    ctx.quadraticCurveTo(cx - 10, cy - 10, cx, cy - 44);
    ctx.closePath();
    ctx.fill();
  }

  // Row 4, Col 1: Engraved Golden Token Prize Brick face
  {
    const x = cellW;
    const y = 4 * cellH;
    const g = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
    g.addColorStop(0, '#fff4b8');
    g.addColorStop(0.45, '#f6ba2d');
    g.addColorStop(1, '#c77a0a');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, cellW, cellH);

    ctx.strokeStyle = '#fff9d6';
    ctx.lineWidth = 10;
    ctx.strokeRect(x + 18, y + 18, cellW - 36, cellH - 36);

    ctx.fillStyle = '#4a2600';
    ctx.font = '900 104px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', x + cellW * 0.5, y + cellH * 0.38);

    ctx.font = '900 54px -apple-system, sans-serif';
    ctx.fillText('TOKEN', x + cellW * 0.5, y + cellH * 0.68);
  }

  return canvas;
}
