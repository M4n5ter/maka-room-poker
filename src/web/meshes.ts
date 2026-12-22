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

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS: Array<{ code: string; sym: string; color: string }> = [
  { code: 's', sym: '♠', color: '#131826' },
  { code: 'h', sym: '♥', color: '#d92d3a' },
  { code: 'd', sym: '♦', color: '#d92d3a' },
  { code: 'c', sym: '♣', color: '#131826' },
];

export function cardCodeToAtlasCell(code: string | null): { col: number; row: number } {
  if (!code || code.length < 2) return { col: 0, row: 4 };
  const rankIdx = RANKS.indexOf(code[0]!.toUpperCase());
  const suitIdx = SUITS.findIndex((s) => s.code === code[1]!.toLowerCase());
  if (rankIdx < 0 || suitIdx < 0) return { col: 0, row: 4 };
  return { col: rankIdx, row: suitIdx };
}

export function buildCardAtlasCanvas(): HTMLCanvasElement {
  const cellW = 96;
  const cellH = 136;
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

  for (let row = 0; row < 4; row++) {
    const suit = SUITS[row]!;
    for (let col = 0; col < 13; col++) {
      const rankLabel = RANKS[col] === 'T' ? '10' : RANKS[col]!;
      const x = col * cellW;
      const y = row * cellH;

      ctx.fillStyle = '#fcfaf4';
      roundedRectPath(x + 2, y + 2, cellW - 4, cellH - 4, 10);
      ctx.fill();
      ctx.strokeStyle = '#d7cfc0';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = suit.color;
      ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(rankLabel, x + 10, y + 10);

      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(suit.sym, x + 11, y + 36);

      ctx.font = '700 50px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(suit.sym, x + cellW * 0.5, y + cellH * 0.58);

      ctx.save();
      ctx.translate(x + cellW - 10, y + cellH - 10);
      ctx.rotate(Math.PI);
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(rankLabel, 0, 0);
      ctx.restore();
    }
  }

  // Row 4, Col 0: ornate navy & gold card back
  {
    const x = 0;
    const y = 4 * cellH;
    ctx.fillStyle = '#faf8f2';
    roundedRectPath(x + 2, y + 2, cellW - 4, cellH - 4, 10);
    ctx.fill();

    const grad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
    grad.addColorStop(0, '#1e356d');
    grad.addColorStop(1, '#102047');
    ctx.fillStyle = grad;
    roundedRectPath(x + 7, y + 7, cellW - 14, cellH - 14, 7);
    ctx.fill();

    ctx.strokeStyle = '#e5b95c';
    ctx.lineWidth = 2;
    roundedRectPath(x + 12, y + 12, cellW - 24, cellH - 24, 5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(229, 185, 92, 0.35)';
    for (let gx = x + 22; gx <= x + cellW - 22; gx += 16) {
      for (let gy = y + 24; gy <= y + cellH - 24; gy += 18) {
        ctx.beginPath();
        ctx.moveTo(gx, gy - 5);
        ctx.lineTo(gx + 5, gy);
        ctx.lineTo(gx, gy + 5);
        ctx.lineTo(gx - 5, gy);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = '#f8d984';
    ctx.font = '800 24px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', x + cellW * 0.5, y + cellH * 0.5);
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
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 6, y + 6, cellW - 12, cellH - 12);

    ctx.fillStyle = '#4a2600';
    ctx.font = '900 34px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', x + cellW * 0.5, y + cellH * 0.38);

    ctx.font = '900 18px -apple-system, sans-serif';
    ctx.fillText('TOKEN', x + cellW * 0.5, y + cellH * 0.68);
  }

  return canvas;
}
