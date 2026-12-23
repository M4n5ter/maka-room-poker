import type { PokerSeatView } from '../engine/table.ts';
import {
  clamp,
  lerp,
  mat4LookAt,
  mat4Multiply,
  mat4Perspective,
  mat4PointAt,
  mat4TRS,
  projectWorldToScreen,
  type Mat4,
  type Vec3,
} from './math3d.ts';
import {
  buildBoxMesh,
  buildCapsuleMesh,
  buildCardAtlasCanvas,
  buildCylinderMesh,
  buildOvalRailMesh,
  buildSphereMesh,
  buildVisorBrimMesh,
  CARD_ATLAS_CELL_H,
  CARD_ATLAS_CELL_W,
  CARD_ATLAS_COLS,
  CARD_ATLAS_ROWS,
  cardCodeToAtlasCell,
  type MeshGeometry,
} from './meshes.ts';
import {
  DEALER_WORLD_POS,
  getSeatWorldAnchor,
  PokerRagdollWorld,
  SEAT_CLAY_COLORS,
  TABLE_RX,
  TABLE_RZ,
} from './ragdoll.ts';

export interface GhostDragState {
  seatIdx: number;
  x: number;
  y: number;
  amount: number;
  dragging: boolean;
  updatedAt: number;
}

export interface ScreenAnchor {
  x: number;
  y: number;
  visible: boolean;
}

export interface SceneScreenAnchors {
  dealerBubble: ScreenAnchor;
  potCenter: ScreenAnchor;
  boardCenter: ScreenAnchor;
  seats: Array<{
    seatIdx: number;
    badge: ScreenAnchor;
    bubble: ScreenAnchor;
    bet: ScreenAnchor;
    card: ScreenAnchor;
  }>;
}

interface GpuMesh {
  vao: WebGLVertexArrayObject;
  indexCount: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;

uniform mat4 uModel;
uniform mat4 uVP;

out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec3 vLocalNorm;
out vec2 vUv;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(mat3(uModel) * aNorm);
  vLocalNorm = aNorm;
  vUv = aUv;
  gl_Position = uVP * wp;
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec3 vLocalNorm;
in vec2 vUv;

uniform vec4 uColor;
uniform vec3 uCameraPos;
uniform float uMetallic;
uniform float uEmissive;
uniform float uUseTex;
uniform vec4 uUvRect;
uniform float uFeltMode;
uniform float uCardMode;
uniform sampler2D uAtlas;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vWorldNorm);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 baseRgb = uColor.rgb;
  float alpha = uColor.a;

  if (uCardMode > 0.5) {
    vec3 cardRgb;
    if (vLocalNorm.y > 0.5) {
      vec2 atlasUv = uUvRect.xy + vUv * uUvRect.zw;
      cardRgb = texture(uAtlas, atlasUv).rgb;
    } else if (vLocalNorm.y < -0.5) {
      vec2 pad = vec2(1.5 / 3952.0, 1.5 / 2130.0);
      vec2 backOrigin = vec2(0.0, 4.0 / 5.0) + pad;
      vec2 backSize = vec2(1.0 / 13.0, 1.0 / 5.0) - pad * 2.0;
      cardRgb = texture(uAtlas, backOrigin + vUv * backSize).rgb;
    } else {
      cardRgb = vec3(0.88, 0.90, 0.94);
    }
    vec3 lampPosC = vec3(0.0, 7.6, 0.4);
    vec3 Lc = normalize(lampPosC - vWorldPos);
    float distC = length(lampPosC - vWorldPos);
    float attenC = 1.0 / (1.0 + 0.012 * distC * distC);
    float wrapC = clamp((dot(N, Lc) + 0.45) / 1.45, 0.0, 1.0);
    vec3 Hc = normalize(Lc + V);
    float specC = pow(max(dot(N, Hc), 0.0), 36.0) * 0.14 * attenC;
    // Keep white card faces crisp & bright on dark felt without tone-map greying or blown-out red/black contrast
    float cardLight = clamp(0.84 + 0.19 * wrapC * attenC, 0.85, 1.02);
    vec3 cardOut = cardRgb * cardLight + vec3(1.0, 0.97, 0.9) * specC;
    cardOut += vec3(0.14, 0.11, 0.02) * uEmissive;
    fragColor = vec4(clamp(cardOut, 0.0, 1.0), alpha);
    return;
  }

  if (uUseTex > 0.5) {
    vec2 atlasUv = uUvRect.xy + vUv * uUvRect.zw;
    vec4 tex = texture(uAtlas, atlasUv);
    baseRgb = mix(baseRgb, tex.rgb, tex.a);
  }

  if (uFeltMode > 0.5) {
    // Radial warm casino felt gradient + subtle gold betting track
    vec2 p = vec2(vWorldPos.x / 4.95, vWorldPos.z / 2.95);
    float r = length(p);
    float spot = exp(-r * r * 1.45);
    baseRgb = mix(vec3(0.04, 0.24, 0.16), vec3(0.09, 0.44, 0.28), spot);
    float railRing = smoothstep(0.018, 0.0, abs(r - 0.78));
    baseRgb = mix(baseRgb, vec3(0.84, 0.70, 0.34), railRing * 0.48);
    // Subtle woven felt grain
    float grain = fract(sin(dot(floor(vWorldPos.xz * 26.0), vec2(12.9898, 78.233))) * 43758.5453);
    baseRgb += (grain - 0.5) * 0.014;
  }

  // Warm overhead poker lamp + soft sky/felt hemisphere bounce
  vec3 lampPos = vec3(0.0, 7.6, 0.4);
  vec3 L = normalize(lampPos - vWorldPos);
  float dist = length(lampPos - vWorldPos);
  float atten = 1.0 / (1.0 + 0.014 * dist * dist);

  float ndotl = max(dot(N, L), 0.0);
  // Soft wrap lighting makes matte clay look chunky & cuddly like Human: Fall Flat
  float wrapDiff = clamp((dot(N, L) + 0.32) / 1.32, 0.0, 1.0);

  vec3 hemiSky = vec3(0.98, 0.94, 0.88);
  vec3 hemiFelt = vec3(0.16, 0.34, 0.24);
  vec3 ambient = mix(hemiFelt, hemiSky, N.y * 0.5 + 0.5) * 0.42;

  // Rim Fresnel glow for soft matte clay silhouette separation
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  vec3 rim = vec3(1.0, 0.96, 0.88) * fresnel * mix(0.24, 0.52, uMetallic);

  vec3 H = normalize(L + V);
  float shininess = mix(14.0, 72.0, uMetallic);
  float spec = pow(max(dot(N, H), 0.0), shininess) * mix(0.14, 0.92, uMetallic);

  vec3 warmLamp = vec3(1.08, 0.99, 0.86) * atten * 1.15;
  vec3 lit = baseRgb * (ambient + warmLamp * wrapDiff) + vec3(1.0, 0.95, 0.82) * spec * atten + rim;
  lit += baseRgb * uEmissive;

  // Soft filmic tone-map
  lit = lit / (lit + vec3(0.65));
  lit = pow(clamp(lit, 0.0, 1.0), vec3(0.92));

  fragColor = vec4(lit, alpha);
}
`;

export class PokerWebGLRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly isWebGL2: boolean;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private atlasTex: WebGLTexture | null = null;
  private meshes: Record<string, GpuMesh> = {};
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private lastVP: Mat4 = mat4Perspective(0.7, 1.6, 0.1, 60);
  private cssWidth = 960;
  private cssHeight = 560;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    if (gl) {
      this.gl = gl;
      this.isWebGL2 = true;
      this.initGL(gl);
    } else {
      this.isWebGL2 = false;
      this.ctx2d = canvas.getContext('2d');
    }
  }

  private initGL(gl: WebGL2RenderingContext): void {
    const compile = (type: number, src: string): WebGLShader => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error('Shader compile failed: ' + gl.getShaderInfoLog(sh));
      }
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Shader link failed: ' + gl.getProgramInfoLog(prog));
    }
    this.program = prog;

    for (const name of [
      'uModel',
      'uVP',
      'uColor',
      'uCameraPos',
      'uMetallic',
      'uEmissive',
      'uUseTex',
      'uUvRect',
      'uFeltMode',
      'uCardMode',
      'uAtlas',
    ]) {
      this.uniforms[name] = gl.getUniformLocation(prog, name);
    }

    this.meshes.sphere = this.uploadMesh(gl, buildSphereMesh(14, 20));
    this.meshes.capsule = this.uploadMesh(gl, buildCapsuleMesh(6, 16, 0.25));
    this.meshes.cylinder = this.uploadMesh(gl, buildCylinderMesh(28));
    this.meshes.box = this.uploadMesh(gl, buildBoxMesh());
    this.meshes.rail = this.uploadMesh(gl, buildOvalRailMesh(TABLE_RX + 0.14, TABLE_RZ + 0.14, 0.27, 68, 14));
    this.meshes.visor = this.uploadMesh(gl, buildVisorBrimMesh(18));

    // Upload procedural 52-card + back + golden Token ingot atlas
    const atlasCanvas = buildCardAtlasCanvas();
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
    if (anisoExt) {
      const maxAniso = gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
      if (maxAniso > 1) {
        gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, maxAniso));
      }
    }
    this.atlasTex = tex;

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  private uploadMesh(gl: WebGL2RenderingContext, geom: MeshGeometry): GpuMesh {
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);

    const bindAttr = (loc: number, data: Float32Array, size: number) => {
      const buf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bindAttr(0, geom.positions, 3);
    bindAttr(1, geom.normals, 3);
    bindAttr(2, geom.uvs, 2);

    const idx = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, indexCount: geom.indices.length };
  }

  resize(width: number, height: number, dpr: number): void {
    this.cssWidth = Math.max(320, width);
    this.cssHeight = Math.max(240, height);
    const scale = Math.min(2, Math.max(1, dpr || 1));
    const pw = Math.floor(this.cssWidth * scale);
    const ph = Math.floor(this.cssHeight * scale);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  render(
    world: PokerRagdollWorld,
    view: PokerSeatView | null,
    ghostDrags: GhostDragState[],
  ): SceneScreenAnchors {
    const aspect = this.cssWidth / Math.max(1, this.cssHeight);
    // Oblique ~43 deg high-angle camera framing the entire table + center ragdoll dealer
    const shakeX = (Math.sin(world.time * 53) * 0.24) * world.cameraShake;
    const shakeY = (Math.cos(world.time * 47) * 0.18) * world.cameraShake;
    const zoomDist = 13.4 - world.cameraZoomPunch * 0.85;
    const camPos: Vec3 = [shakeX, zoomDist * 0.72 + shakeY, zoomDist * 0.86];
    const camTarget: Vec3 = [0, 0.05, 0.12];

    const proj = mat4Perspective(0.65, aspect, 0.2, 60);
    const viewMat = mat4LookAt(camPos, camTarget, [0, 1, 0]);
    const vp = mat4Multiply(proj, viewMat);
    this.lastVP = vp;

    if (this.gl && this.program) {
      this.renderWebGL(this.gl, vp, camPos, world, view, ghostDrags);
    } else if (this.ctx2d) {
      this.renderFallback2D(this.ctx2d, vp, world, view);
    }

    return this.computeAnchors(vp, world, view);
  }

  private drawMesh(
    gl: WebGL2RenderingContext,
    meshName: string,
    model: Mat4,
    color: [number, number, number, number],
    opts?: {
      metallic?: number;
      emissive?: number;
      feltMode?: boolean;
      cardMode?: boolean;
      atlasCell?: { col: number; row: number };
    },
  ): void {
    const mesh = this.meshes[meshName];
    if (!mesh) return;
    gl.uniformMatrix4fv(this.uniforms.uModel, false, model);
    gl.uniform4f(this.uniforms.uColor, color[0], color[1], color[2], color[3]);
    gl.uniform1f(this.uniforms.uMetallic, opts?.metallic ?? 0.08);
    gl.uniform1f(this.uniforms.uEmissive, opts?.emissive ?? 0.0);
    gl.uniform1f(this.uniforms.uFeltMode, opts?.feltMode ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uCardMode, opts?.cardMode ? 1.0 : 0.0);
    if (opts?.atlasCell) {
      const padU = 1.5 / (CARD_ATLAS_COLS * CARD_ATLAS_CELL_W);
      const padV = 1.5 / (CARD_ATLAS_ROWS * CARD_ATLAS_CELL_H);
      const u = opts.atlasCell.col / CARD_ATLAS_COLS + padU;
      const v = opts.atlasCell.row / CARD_ATLAS_ROWS + padV;
      gl.uniform1f(this.uniforms.uUseTex, 1.0);
      gl.uniform4f(
        this.uniforms.uUvRect,
        u,
        v,
        1 / CARD_ATLAS_COLS - padU * 2,
        1 / CARD_ATLAS_ROWS - padV * 2,
      );
    } else {
      gl.uniform1f(this.uniforms.uUseTex, 0.0);
      gl.uniform4f(this.uniforms.uUvRect, 0, 0, 1, 1);
    }
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  private drawShadowDisk(gl: WebGL2RenderingContext, x: number, z: number, rx: number, rz: number, alpha = 0.28): void {
    this.drawMesh(
      gl,
      'cylinder',
      mat4TRS(x, 0.012, z, 0, 0, 0, rx, 0.005, rz),
      [0.01, 0.04, 0.03, alpha],
      { metallic: 0 },
    );
  }

  private renderWebGL(
    gl: WebGL2RenderingContext,
    vp: Mat4,
    camPos: Vec3,
    world: PokerRagdollWorld,
    view: PokerSeatView | null,
    ghostDrags: GhostDragState[],
  ): void {
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.045, 0.058, 0.082, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uniforms.uVP, false, vp);
    gl.uniform3f(this.uniforms.uCameraPos, camPos[0], camPos[1], camPos[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.uniforms.uAtlas, 0);

    // 1. Table pedestal + oval emerald felt + mahogany wood rail
    this.drawMesh(gl, 'cylinder', mat4TRS(0, -1.15, 0, 0, 0, 0, 3.2, 1.9, 1.8), [0.14, 0.08, 0.06, 1.0], { metallic: 0.15 });
    this.drawMesh(gl, 'cylinder', mat4TRS(0, -0.14, 0, 0, 0, 0, TABLE_RX, 0.28, TABLE_RZ), [0.06, 0.34, 0.21, 1.0], { feltMode: true, metallic: 0.04 });
    this.drawMesh(gl, 'rail', mat4TRS(0, 0.05, 0, 0, 0, 0, 1, 1, 1), [0.34, 0.17, 0.09, 1.0], { metallic: 0.32 });

    // 2. Center Ragdoll Clay Dealer (Human: Fall Flat style!)
    this.renderDealer(gl, world);

    // 3. Seated soft-body clay players + their cards + street bet stacks
    const maxSeats = view?.maxSeats ?? 8;
    const mySeatIdx = view?.mySeatIdx ?? null;
    const isShowdown = view?.phase === 'showdown';
    const winnerSeatSet = new Set<number>();
    const winningCardCodes = new Set<string>();
    if (isShowdown && view?.lastResult && !view.lastResult.endedByFold) {
      for (const w of view.lastResult.winners) {
        winnerSeatSet.add(w.seatIdx);
        if (w.hand?.bestFive) {
          for (const code of w.hand.bestFive) winningCardCodes.add(code);
        }
      }
    }

    if (view) {
      for (let i = 0; i < view.seats.length; i++) {
        const seat = view.seats[i];
        const anchor = getSeatWorldAnchor(i, mySeatIdx, maxSeats);
        if (!seat) {
          // Subtle recessed ring on table rim for open seat
          this.drawMesh(gl, 'cylinder', mat4TRS(anchor.cardPos[0], 0.015, anchor.cardPos[2], 0, 0, 0, 0.36, 0.01, 0.36), [0.95, 0.85, 0.55, 0.14], { metallic: 0.2 });
          continue;
        }
        this.renderSeatClayCharacter(gl, world, seat, mySeatIdx, maxSeats);

        // Seat's hole cards on felt: enlarged, tilted toward camera, tucked cleanly between badge and board
        if (seat.cardCount > 0 && !seat.folded) {
          const isFaceUp = Boolean(seat.holeCards && seat.holeCards.length > 0);
          const cardScale = isFaceUp ? 0.83 : 0.76;
          const spreadX = isFaceUp ? 0.295 : 0.25;
          const tiltRx = 0.35; // ~20 deg pitch toward camera to eliminate perspective squash
          const isWinnerSeat = winnerSeatSet.has(seat.seatIdx);
          for (let c = 0; c < seat.cardCount; c++) {
            const code = seat.holeCards ? seat.holeCards[c] ?? null : null;
            const cx = anchor.cardPos[0] + (c === 0 ? -spreadX : spreadX);
            const cz = anchor.cardPos[2];
            const isWinCard = Boolean(
              isShowdown && isWinnerSeat && code && (winningCardCodes.size === 0 || winningCardCodes.has(code)),
            );
            const cy = 0.19 + c * 0.01 + (isWinCard ? 0.045 : 0);
            this.drawCard3D(gl, cx, cy, cz, tiltRx, c === 0 ? -0.055 : 0.055, 0, code, cardScale, isWinCard);
          }
        }

        // Seat's street bet chip stack
        if (seat.streetBet > 0) {
          this.drawChipStack(gl, anchor.betPos[0], anchor.betPos[2], seat.streetBet, 1.0);
        }

        // Dealer button puck
        if (seat.isDealer) {
          const bx = anchor.betPos[0] * 0.86 + 0.52;
          const bz = anchor.betPos[2] * 0.86;
          this.drawMesh(gl, 'cylinder', mat4TRS(bx, 0.045, bz, 0, 0, 0, 0.22, 0.07, 0.22), [0.98, 0.95, 0.82, 1.0], { metallic: 0.45, emissive: 0.1 });
        }
      }

      // 4. Community cards across center felt: ~1.35x enlarged, 16 deg camera tilt, clean breathing room
      const boardScale = 1.1;
      const boardTiltRx = 0.28; // ~16 deg pitch toward camera
      for (let i = 0; i < view.communityCards.length; i++) {
        const code = view.communityCards[i]!;
        const cx = (i - 2) * 0.85;
        const isWinCard = Boolean(isShowdown && winningCardCodes.has(code));
        const cy = 0.2 + (isWinCard ? 0.045 : 0);
        this.drawCard3D(gl, cx, cy, -0.24, boardTiltRx, 0, 0, code, boardScale, isWinCard);
      }

      // 5. Central pot chip mountain
      if (view.potTotal > 0) {
        const stacks = Math.min(5, Math.max(1, Math.ceil(view.potTotal / 180)));
        for (let s = 0; s < stacks; s++) {
          const ang = (s / stacks) * Math.PI * 2 + 0.4;
          const rad = stacks === 1 ? 0 : 0.34;
          this.drawChipStack(gl, Math.cos(ang) * rad, 0.88 + Math.sin(ang) * rad * 0.65, Math.ceil(view.potTotal / stacks), 1.08);
        }
      }
    }

    // 6. Flying 3D flipping cards
    for (const fc of world.flyingCards) {
      if (fc.elapsed < fc.delay) continue;
      const t = clamp((fc.elapsed - fc.delay) / fc.duration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const x = lerp(fc.startPos[0], fc.endPos[0], ease);
      const z = lerp(fc.startPos[2], fc.endPos[2], ease);
      const y = lerp(fc.startPos[1], fc.endPos[1], ease) + Math.sin(t * Math.PI) * 1.15;
      const roll = fc.flipFaceUp ? (1 - ease) * Math.PI : Math.sin(t * Math.PI) * 0.45;
      const yaw = lerp(fc.startYaw, fc.endYaw, ease) + (1 - ease) * 3.14;
      this.drawCard3D(gl, x, y, z, Math.sin(t * Math.PI) * 0.25, yaw, roll, t > 0.5 && fc.flipFaceUp ? fc.code : null, 0.78);
    }

    // 7. Tossed chips in flight
    for (const ch of world.chipTosses) {
      if (ch.elapsed < 0) continue;
      const t = clamp(ch.elapsed / ch.duration, 0, 1);
      const x = lerp(ch.startPos[0], ch.endPos[0], t);
      const z = lerp(ch.startPos[2], ch.endPos[2], t);
      const y = lerp(ch.startPos[1], ch.endPos[1], t) + Math.sin(t * Math.PI) * 0.85;
      this.drawMesh(gl, 'cylinder', mat4TRS(x, y, z, t * 5, t * 3, 0, 0.17, 0.055, 0.17), [ch.color[0], ch.color[1], ch.color[2], 1.0], { metallic: 0.4 });
    }

    // 8. Glowing Golden Token Prize Bricks in the pot!
    for (const b of world.tokenBricks) {
      this.drawShadowDisk(gl, b.x, b.z, 0.34, 0.22, 0.22);
      const pulse = 0.24 + 0.16 * Math.sin(b.glowPhase);
      this.drawMesh(
        gl,
        'box',
        mat4TRS(b.x, b.y, b.z, b.rx, b.ry, b.rz, 0.56, 0.18, 0.36),
        [1.0, 0.84, 0.26, 1.0],
        {
          metallic: 0.88,
          emissive: pulse,
          atlasCell: { col: 1, row: 4 },
        },
      );
    }

    // 9. 60Hz Live Ghost Chip Drags over the felt
    const now = Date.now();
    for (const g of ghostDrags) {
      if (!g.dragging || now - g.updatedAt > 900) continue;
      const wx = (g.x - 0.5) * TABLE_RX * 1.5;
      const wz = (g.y - 0.5) * TABLE_RZ * 1.5;
      const hoverY = 0.35 + Math.sin(world.time * 8) * 0.06;
      this.drawShadowDisk(gl, wx, wz, 0.28, 0.28, 0.18);
      this.drawMesh(gl, 'cylinder', mat4TRS(wx, hoverY, wz, 0, world.time * 2, 0, 0.22, 0.14, 0.22), [1.0, 0.82, 0.32, 0.82], { metallic: 0.65, emissive: 0.25 });
    }

    // 10. Sparkles / gold bursts
    for (const sp of world.sparks) {
      const alpha = clamp(1 - sp.life / sp.maxLife, 0, 1);
      this.drawMesh(
        gl,
        'sphere',
        mat4TRS(sp.x, sp.y, sp.z, 0, 0, 0, sp.size, sp.size, sp.size),
        [sp.color[0], sp.color[1], sp.color[2], alpha],
        { metallic: 0.4, emissive: 0.85 },
      );
    }
  }

  private renderDealer(gl: WebGL2RenderingContext, world: PokerRagdollWorld): void {
    const p = world.getDealerPose();
    const clayWhite: [number, number, number, number] = [0.95, 0.94, 0.92, 1.0];
    const clayJoint: [number, number, number, number] = [0.9, 0.89, 0.86, 1.0];

    this.drawShadowDisk(gl, p.pos[0], p.pos[2] + 0.15, 0.82, 0.62, 0.32);

    // Chubby matte-white clay torso capsule
    this.drawMesh(
      gl,
      'capsule',
      mat4TRS(p.pos[0], p.pos[1], p.pos[2], p.torsoPitch, p.torsoYaw, p.torsoRoll, 0.58, 1.15, 0.5),
      clayWhite,
      { metallic: 0.04 },
    );

    // Crimson dealer bow tie
    const bowY = p.pos[1] + 0.42;
    const bowZ = p.pos[2] + 0.46 + Math.sin(p.torsoPitch) * 0.28;
    this.drawMesh(gl, 'box', mat4TRS(p.pos[0] - 0.14, bowY, bowZ, 0, p.torsoYaw, 0.22, 0.22, 0.12, 0.08), [0.86, 0.14, 0.18, 1.0], { metallic: 0.15 });
    this.drawMesh(gl, 'box', mat4TRS(p.pos[0] + 0.14, bowY, bowZ, 0, p.torsoYaw, -0.22, 0.22, 0.12, 0.08), [0.86, 0.14, 0.18, 1.0], { metallic: 0.15 });
    this.drawMesh(gl, 'sphere', mat4TRS(p.pos[0], bowY, bowZ + 0.02, 0, 0, 0, 0.075, 0.075, 0.075), [0.72, 0.08, 0.12, 1.0]);

    // Big wobbly matte-white clay head
    this.drawMesh(
      gl,
      'sphere',
      mat4TRS(p.headPos[0], p.headPos[1], p.headPos[2], p.headPitch, p.headYaw, p.headRoll, 0.46, 0.44, 0.45),
      clayWhite,
      { metallic: 0.04 },
    );

    // Expressive eyes + mouth on front of head
    const sy = Math.sin(p.headYaw);
    const cy = Math.cos(p.headYaw);
    const eyeScaleY = p.eyeSquint > 0.5 ? 0.024 : p.mouthOpen > 0.5 ? 0.068 : 0.052;
    for (const side of [-1, 1]) {
      const ex = p.headPos[0] + sy * 0.4 + cy * side * 0.16;
      const ey = p.headPos[1] + 0.04;
      const ez = p.headPos[2] + cy * 0.4 - sy * side * 0.16;
      this.drawMesh(gl, 'sphere', mat4TRS(ex, ey, ez, 0, 0, 0, 0.052, eyeScaleY, 0.04), [0.1, 0.11, 0.14, 1.0]);
    }
    if (p.mouthOpen > 0.2) {
      const mx = p.headPos[0] + sy * 0.42;
      const my = p.headPos[1] - 0.13;
      const mz = p.headPos[2] + cy * 0.42;
      this.drawMesh(gl, 'sphere', mat4TRS(mx, my, mz, 0, 0, 0, 0.085 * p.mouthOpen, 0.11 * p.mouthOpen, 0.05), [0.22, 0.08, 0.1, 1.0]);
    }

    // Little emerald casino visor cap (pops off into mid-air during freakout!)
    const vx = p.visorPos[0];
    const vy = p.visorPos[1];
    const vz = p.visorPos[2];
    this.drawMesh(gl, 'cylinder', mat4TRS(vx, vy, vz, p.visorPitch, p.visorYaw, p.visorRoll, 0.44, 0.1, 0.44), [0.96, 0.96, 0.95, 1.0], { metallic: 0.1 });
    this.drawMesh(gl, 'visor', mat4TRS(vx, vy - 0.02, vz, p.visorPitch, p.visorYaw, p.visorRoll, 0.45, 0.45, 0.45), [0.12, 0.82, 0.46, 0.84], { metallic: 0.45, emissive: 0.14 });

    // Floppy multi-joint noodle arms (shoulder -> elbow -> hand)
    this.drawNoodleArm(gl, p.leftShoulder, p.leftElbow, p.leftHand, clayWhite, clayJoint, 0.13);
    this.drawNoodleArm(gl, p.rightShoulder, p.rightElbow, p.rightHand, clayWhite, clayJoint, 0.13);
  }

  private renderSeatClayCharacter(
    gl: WebGL2RenderingContext,
    world: PokerRagdollWorld,
    seat: NonNullable<PokerSeatView['seats'][number]>,
    mySeatIdx: number | null,
    maxSeats: number,
  ): void {
    const pose = world.getSeatPose(seat.seatIdx, mySeatIdx, maxSeats);
    const rgb = SEAT_CLAY_COLORS[seat.seatIdx % SEAT_CLAY_COLORS.length]!;
    const dim = seat.folded ? 0.55 : 1.0;
    const bodyCol: [number, number, number, number] = [rgb[0] * dim, rgb[1] * dim, rgb[2] * dim, 1.0];
    const lightClay: [number, number, number, number] = [
      Math.min(1, rgb[0] * 0.35 + 0.65) * dim,
      Math.min(1, rgb[1] * 0.35 + 0.65) * dim,
      Math.min(1, rgb[2] * 0.35 + 0.65) * dim,
      1.0,
    ];

    this.drawShadowDisk(gl, pose.worldPos[0], pose.worldPos[2], 0.56, 0.48, 0.25);

    // Active-turn glowing ring around seat base
    if (seat.isActing) {
      const pulse = 0.58 + 0.08 * Math.sin(world.time * 7);
      this.drawMesh(gl, 'cylinder', mat4TRS(pose.worldPos[0], 0.025, pose.worldPos[2], 0, 0, 0, pulse, 0.02, pulse), [1.0, 0.84, 0.28, 0.72], { emissive: 0.6 });
    }

    // Clay torso
    this.drawMesh(
      gl,
      'capsule',
      mat4TRS(pose.torsoPos[0], pose.torsoPos[1], pose.torsoPos[2], pose.torsoPitch, pose.facingYaw, pose.torsoRoll, 0.42, 0.86, 0.38),
      bodyCol,
      { metallic: 0.05 },
    );

    // Big wobbly clay head
    this.drawMesh(
      gl,
      'sphere',
      mat4TRS(pose.headPos[0], pose.headPos[1], pose.headPos[2], pose.headPitch, pose.headYaw, pose.headRoll, 0.34, 0.33, 0.33),
      lightClay,
      { metallic: 0.05 },
    );

    const isAgent = seat.kind === 'agent';
    const fx = Math.sin(pose.facingYaw);
    const fz = Math.cos(pose.facingYaw);

    if (isAgent) {
      // Glowing AI cyber-visor goggles across face
      this.drawMesh(
        gl,
        'box',
        mat4TRS(
          pose.headPos[0] + fx * 0.26,
          pose.headPos[1] + 0.03,
          pose.headPos[2] + fz * 0.26,
          pose.headPitch,
          pose.headYaw,
          pose.headRoll,
          0.46,
          0.14,
          0.16,
        ),
        [0.18, 0.88, 1.0, 0.96],
        { metallic: 0.75, emissive: 0.55 },
      );
      // Glowing bobbing AI antenna stalk + pulsing beacon orb!
      const baseTop: Vec3 = [pose.headPos[0], pose.headPos[1] + 0.28, pose.headPos[2]];
      this.drawMesh(gl, 'capsule', mat4PointAt(baseTop[0], baseTop[1], baseTop[2], pose.antennaTip[0], pose.antennaTip[1], pose.antennaTip[2], 0.036), [0.45, 0.55, 0.68, 1.0], { metallic: 0.7 });
      const orbColor: [number, number, number, number] = seat.isBot
        ? [0.74, 0.42, 1.0, 1.0]
        : [0.16, 0.94, 1.0, 1.0];
      this.drawMesh(gl, 'sphere', mat4TRS(pose.antennaTip[0], pose.antennaTip[1], pose.antennaTip[2], 0, 0, 0, 0.1, 0.1, 0.1), orbColor, {
        metallic: 0.3,
        emissive: 0.65 * pose.antennaGlow,
      });
    } else {
      // Cozy human eyes + neck scarf collar
      const rx = Math.cos(pose.facingYaw);
      const rz = -Math.sin(pose.facingYaw);
      for (const side of [-1, 1]) {
        this.drawMesh(
          gl,
          'sphere',
          mat4TRS(
            pose.headPos[0] + fx * 0.3 + rx * side * 0.11,
            pose.headPos[1] + 0.03,
            pose.headPos[2] + fz * 0.3 + rz * side * 0.11,
            0,
            0,
            0,
            0.042,
            0.046,
            0.04,
          ),
          [0.12, 0.13, 0.16, 1.0],
        );
      }
      this.drawMesh(
        gl,
        'cylinder',
        mat4TRS(pose.torsoPos[0], pose.torsoPos[1] + 0.32, pose.torsoPos[2], 0, pose.facingYaw, 0, 0.32, 0.09, 0.32),
        [0.98, 0.88, 0.58, 1.0],
        { metallic: 0.1 },
      );
    }

    // Floppy clay arms
    this.drawNoodleArm(gl, pose.leftShoulder, pose.leftElbow, pose.leftHand, bodyCol, lightClay, 0.095);
    this.drawNoodleArm(gl, pose.rightShoulder, pose.rightElbow, pose.rightHand, bodyCol, lightClay, 0.095);
  }

  private drawNoodleArm(
    gl: WebGL2RenderingContext,
    shoulder: Vec3,
    elbow: Vec3,
    hand: Vec3,
    armCol: [number, number, number, number],
    handCol: [number, number, number, number],
    radius: number,
  ): void {
    this.drawMesh(gl, 'capsule', mat4PointAt(shoulder[0], shoulder[1], shoulder[2], elbow[0], elbow[1], elbow[2], radius), armCol, { metallic: 0.04 });
    this.drawMesh(gl, 'capsule', mat4PointAt(elbow[0], elbow[1], elbow[2], hand[0], hand[1], hand[2], radius * 0.92), armCol, { metallic: 0.04 });
    this.drawMesh(gl, 'sphere', mat4TRS(hand[0], hand[1], hand[2], 0, 0, 0, radius * 1.35, radius * 1.25, radius * 1.35), handCol, { metallic: 0.04 });
  }

  private drawCard3D(
    gl: WebGL2RenderingContext,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    code: string | null,
    scale: number,
    highlight = false,
  ): void {
    const shadowZ = z + Math.sin(rx) * 0.12 * scale;
    this.drawShadowDisk(gl, x, shadowZ, 0.37 * scale, 0.48 * scale, highlight ? 0.28 : 0.24);
    if (highlight) {
      // Crisp golden showdown halo rim slightly behind winning card
      this.drawMesh(
        gl,
        'box',
        mat4TRS(x, y - 0.016, z, rx, ry, rz, 0.77 * scale, 0.018, 1.05 * scale),
        [1.0, 0.82, 0.22, 0.95],
        { metallic: 0.25, emissive: 0.9 },
      );
    }
    const cell = cardCodeToAtlasCell(code);
    this.drawMesh(
      gl,
      'box',
      mat4TRS(x, y, z, rx, ry, rz, 0.68 * scale, 0.028, 0.96 * scale),
      [1, 1, 1, 1],
      { metallic: 0.08, emissive: highlight ? 0.45 : 0.0, cardMode: true, atlasCell: cell },
    );
  }

  private drawChipStack(gl: WebGL2RenderingContext, x: number, z: number, amount: number, scale: number): void {
    const count = clamp(Math.ceil(Math.log2(Math.max(2, amount / 10))) + 1, 1, 9);
    const colors: Array<[number, number, number]> = [
      [0.88, 0.24, 0.24],
      [0.2, 0.56, 0.94],
      [0.18, 0.72, 0.42],
      [0.18, 0.18, 0.22],
      [0.96, 0.78, 0.24],
    ];
    this.drawShadowDisk(gl, x, z, 0.22 * scale, 0.22 * scale, 0.24);
    for (let i = 0; i < count; i++) {
      const col = colors[(i + (amount >= 200 ? 2 : 0)) % colors.length]!;
      this.drawMesh(
        gl,
        'cylinder',
        mat4TRS(x, 0.04 + i * 0.052 * scale, z, 0, i * 0.6, 0, 0.18 * scale, 0.048 * scale, 0.18 * scale),
        [col[0], col[1], col[2], 1.0],
        { metallic: 0.36 },
      );
    }
  }

  private renderFallback2D(
    ctx: CanvasRenderingContext2D,
    vp: Mat4,
    world: PokerRagdollWorld,
    view: PokerSeatView | null,
  ): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, w * 0.7);
    bg.addColorStop(0, '#132032');
    bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Oval felt
    ctx.save();
    ctx.fillStyle = '#522916';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.52, w * 0.39, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14623e';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.51, w * 0.36, h * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Cute 2D fallback ragdoll dealer silhouette
    const dp = projectWorldToScreen(vp, DEALER_WORLD_POS[0], 1.2, DEALER_WORLD_POS[2], w, h);
    ctx.fillStyle = '#f2efe9';
    ctx.beginPath();
    ctx.arc(dp.x, dp.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1ed175';
    ctx.fillRect(dp.x - 24, dp.y - 26, 48, 10);

    if (view) {
      for (const b of world.tokenBricks) {
        const bp = projectWorldToScreen(vp, b.x, b.y, b.z, w, h);
        ctx.fillStyle = '#f6bc2e';
        ctx.fillRect(bp.x - 14, bp.y - 8, 28, 16);
      }
    }
  }

  private computeAnchors(vp: Mat4, world: PokerRagdollWorld, view: PokerSeatView | null): SceneScreenAnchors {
    const dealerPose = world.getDealerPose();
    const dealerBubble = projectWorldToScreen(
      vp,
      dealerPose.headPos[0],
      dealerPose.headPos[1] + 0.85,
      dealerPose.headPos[2],
      this.cssWidth,
      this.cssHeight,
    );
    const potCenter = projectWorldToScreen(vp, 0, 0.45, 0.88, this.cssWidth, this.cssHeight);
    const boardCenter = projectWorldToScreen(vp, 0, 0.2, -0.24, this.cssWidth, this.cssHeight);

    const maxSeats = view?.maxSeats ?? 8;
    const mySeatIdx = view?.mySeatIdx ?? null;
    const seats: SceneScreenAnchors['seats'] = [];
    for (let i = 0; i < maxSeats; i++) {
      const anchor = getSeatWorldAnchor(i, mySeatIdx, maxSeats);
      // Push side badges slightly outward on X so they never touch the enlarged hole cards
      const badgeOffsetZ = anchor.pos[2] > 1.8 ? 0.22 : anchor.pos[2] > 0 ? 0.36 : -0.28;
      const badge = projectWorldToScreen(
        vp,
        anchor.pos[0] * 1.03,
        0.16,
        anchor.pos[2] + badgeOffsetZ,
        this.cssWidth,
        this.cssHeight,
      );
      const bubble = projectWorldToScreen(vp, anchor.pos[0] * 1.05, 1.84, anchor.pos[2], this.cssWidth, this.cssHeight);
      const bet = projectWorldToScreen(vp, anchor.betPos[0], 0.42, anchor.betPos[2], this.cssWidth, this.cssHeight);
      const card = projectWorldToScreen(vp, anchor.cardPos[0], 0.2, anchor.cardPos[2], this.cssWidth, this.cssHeight);
      seats.push({ seatIdx: i, badge, bubble, bet, card });
    }
    return { dealerBubble, potCenter, boardCenter, seats };
  }
}
