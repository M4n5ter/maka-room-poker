import { clamp, lerp, stepSpring, type Spring1D, type Vec3 } from './math3d.ts';

export const TABLE_RX = 4.95;
export const TABLE_RZ = 2.95;
export const DEALER_WORLD_POS: Vec3 = [0, 0, -2.55];

export type DealerMood = 'idle' | 'deal' | 'faceplant' | 'freakout' | 'fold_sigh' | 'showdown_sweep';

export interface DealerPose {
  pos: Vec3;
  torsoPitch: number;
  torsoRoll: number;
  torsoYaw: number;
  torsoBounceY: number;
  headPos: Vec3;
  headPitch: number;
  headRoll: number;
  headYaw: number;
  visorPos: Vec3;
  visorPitch: number;
  visorRoll: number;
  visorYaw: number;
  leftShoulder: Vec3;
  leftElbow: Vec3;
  leftHand: Vec3;
  rightShoulder: Vec3;
  rightElbow: Vec3;
  rightHand: Vec3;
  mouthOpen: number;
  eyeSquint: number;
}

export interface SeatClayPose {
  seatIdx: number;
  worldPos: Vec3;
  facingYaw: number;
  torsoPos: Vec3;
  torsoPitch: number;
  torsoRoll: number;
  headPos: Vec3;
  headPitch: number;
  headRoll: number;
  headYaw: number;
  leftShoulder: Vec3;
  leftElbow: Vec3;
  leftHand: Vec3;
  rightShoulder: Vec3;
  rightElbow: Vec3;
  rightHand: Vec3;
  antennaTip: Vec3;
  antennaGlow: number;
  bounceY: number;
}

export interface FlyingCardAnim {
  id: number;
  code: string | null;
  startPos: Vec3;
  endPos: Vec3;
  startYaw: number;
  endYaw: number;
  flipFaceUp: boolean;
  elapsed: number;
  duration: number;
  delay: number;
}

export interface TokenBrickAnim {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  settled: boolean;
  sweepTarget: Vec3 | null;
  sweepProgress: number;
  glowPhase: number;
}

export interface ChipTossAnim {
  id: number;
  color: [number, number, number];
  startPos: Vec3;
  endPos: Vec3;
  elapsed: number;
  duration: number;
}

export interface SparkAnim {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: [number, number, number];
  life: number;
  maxLife: number;
  size: number;
}

export const SEAT_CLAY_COLORS: ReadonlyArray<[number, number, number]> = [
  [0.96, 0.48, 0.42], // coral clay
  [0.36, 0.72, 0.98], // sky clay
  [0.38, 0.86, 0.62], // mint clay
  [0.74, 0.56, 0.98], // lavender clay
  [0.98, 0.78, 0.34], // butter gold clay
  [0.98, 0.56, 0.76], // bubble pink clay
  [0.32, 0.84, 0.88], // aqua cyan clay
  [0.95, 0.62, 0.35], // tangerine clay
];

// Evenly spaced 8-seat oval angles leaving top-center (-Z) open for the ragdoll clay dealer:
const EVEN_8_ANGLES = [
  Math.PI * 0.5,   // visual slot 0: bottom center (local hero)
  Math.PI * 0.72,  // visual slot 1: lower-left
  Math.PI * 0.96,  // visual slot 2: mid-left
  Math.PI * 1.22,  // visual slot 3: upper-left
  Math.PI * 1.78,  // visual slot 4: upper-right
  Math.PI * 0.04,  // visual slot 5: mid-right
  Math.PI * 0.28,  // visual slot 6: lower-right
  Math.PI * 0.61,  // visual slot 7: bottom-left-inner (only used in 8-seat)
];

export function getVisualSlotForSeat(seatIdx: number, mySeatIdx: number | null, maxSeats = 8): number {
  const n = Math.max(2, Math.min(8, maxSeats));
  const anchor = mySeatIdx !== null && mySeatIdx >= 0 ? mySeatIdx : 0;
  return (seatIdx - anchor + n) % n;
}

export function getSeatWorldAnchor(
  seatIdx: number,
  mySeatIdx: number | null,
  maxSeats = 8,
): { pos: Vec3; cardPos: Vec3; betPos: Vec3; facingYaw: number; angle: number } {
  const slot = getVisualSlotForSeat(seatIdx, mySeatIdx, maxSeats);
  // Distribute seats symmetrically along the arc from +0.5*PI clockwise, leaving [-1.32*PI..-1.68*PI] clear for dealer
  const arcOrder =
    maxSeats <= 6
      ? [Math.PI * 0.5, Math.PI * 0.8, Math.PI * 1.14, Math.PI * 1.86, Math.PI * 0.2, Math.PI * 0.35]
      : [
          Math.PI * 0.5,
          Math.PI * 0.72,
          Math.PI * 0.96,
          Math.PI * 1.2,
          Math.PI * 1.8,
          Math.PI * 0.04,
          Math.PI * 0.28,
          Math.PI * 0.61,
        ];
  const angle = arcOrder[slot] ?? EVEN_8_ANGLES[slot % EVEN_8_ANGLES.length]!;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);

  const rxSeat = TABLE_RX + 0.95;
  const rzSeat = TABLE_RZ + 0.92;
  const px = ca * rxSeat;
  const pz = sa * rzSeat;
  const facingYaw = Math.atan2(-px, -pz);

  const cardPos: Vec3 = [ca * (TABLE_RX - 0.95), 0.05, sa * (TABLE_RZ - 0.72)];
  const betPos: Vec3 = [ca * (TABLE_RX - 1.85), 0.04, sa * (TABLE_RZ - 1.32)];
  return { pos: [px, 0, pz], cardPos, betPos, facingYaw, angle };
}

interface NoodleArmSprings {
  elbowX: Spring1D;
  elbowY: Spring1D;
  elbowZ: Spring1D;
  handX: Spring1D;
  handY: Spring1D;
  handZ: Spring1D;
}

function makeSpring(v = 0): Spring1D {
  return { value: v, velocity: 0 };
}

function makeArmSprings(x: number, y: number, z: number): NoodleArmSprings {
  return {
    elbowX: makeSpring(x),
    elbowY: makeSpring(y),
    elbowZ: makeSpring(z),
    handX: makeSpring(x),
    handY: makeSpring(y - 0.35),
    handZ: makeSpring(z + 0.35),
  };
}

export class PokerRagdollWorld {
  time = 0;
  cameraShake = 0;
  cameraZoomPunch = 0;

  // Dealer ragdoll state
  mood: DealerMood = 'idle';
  moodTimer = 0;
  moodDuration = 0;
  dealerSpeech: string | null = null;
  dealerSpeechTimer = 0;
  sweepTargetPos: Vec3 = [0, 0.1, 1.8];
  dealCount = 0;

  private dTorsoPitch = makeSpring(0);
  private dTorsoRoll = makeSpring(0);
  private dTorsoYaw = makeSpring(0);
  private dBounceY = makeSpring(0);
  private dHeadPitch = makeSpring(0);
  private dHeadRoll = makeSpring(0);
  private dHeadYaw = makeSpring(0);

  // Detachable casino visor cap physics!
  private visorOffsetY = 0;
  private visorVelY = 0;
  private visorPitch = 0;
  private visorRoll = 0;
  private visorSpinP = 0;
  private visorSpinR = 0;
  private visorCrookedRoll = 0;

  private dLeftArm = makeArmSprings(-0.75, 0.75, -2.0);
  private dRightArm = makeArmSprings(0.75, 0.75, -2.0);

  // Seated clay character spring states (8 seats)
  private seatBounce: Spring1D[] = Array.from({ length: 8 }, () => makeSpring(0));
  private seatPitch: Spring1D[] = Array.from({ length: 8 }, () => makeSpring(0));
  private seatHeadRoll: Spring1D[] = Array.from({ length: 8 }, () => makeSpring(0));
  private seatArmLift: Spring1D[] = Array.from({ length: 8 }, () => makeSpring(0));
  private seatAntennaX: Spring1D[] = Array.from({ length: 8 }, () => makeSpring(0));
  private seatAntennaZ: Spring1D[] = Array.from({ length: 8 }, () => makeSpring(0));
  private seatReactTimer: number[] = Array.from({ length: 8 }, () => 0);
  private seatReactKind: Array<'none' | 'allin' | 'fold' | 'win' | 'raise'> = Array.from(
    { length: 8 },
    () => 'none',
  );

  // Dynamic 3D physics props
  flyingCards: FlyingCardAnim[] = [];
  tokenBricks: TokenBrickAnim[] = [];
  chipTosses: ChipTossAnim[] = [];
  sparks: SparkAnim[] = [];
  private nextPropId = 1;

  triggerDeal(
    seatedTargets: Array<{ seatIdx: number; cardPos: Vec3; cards: Array<string | null> }>,
    caption: string,
    faceplantCaption: string,
  ): void {
    this.dealCount++;
    const doFaceplant = this.dealCount % 3 === 0;
    this.mood = doFaceplant ? 'faceplant' : 'deal';
    this.moodTimer = 0;
    this.moodDuration = doFaceplant ? 2.15 : 1.45;
    this.dealerSpeech = doFaceplant ? faceplantCaption : caption;
    this.dealerSpeechTimer = 2.6;

    // Baseball pitcher windup impulse
    this.dTorsoYaw.velocity -= 6.5;
    this.dTorsoPitch.velocity += doFaceplant ? 7.5 : 3.2;

    // Launch parabolic flying cards to every seated player
    let delay = 0.08;
    for (let round = 0; round < 2; round++) {
      for (const target of seatedTargets) {
        const cardCode = target.cards[round] ?? null;
        this.flyingCards.push({
          id: this.nextPropId++,
          code: cardCode,
          startPos: [DEALER_WORLD_POS[0] + 0.45, 0.88, DEALER_WORLD_POS[2] + 0.55],
          endPos: [target.cardPos[0] + (round === 0 ? -0.22 : 0.22), 0.05 + round * 0.01, target.cardPos[2]],
          startYaw: 0,
          endYaw: (round === 0 ? -0.1 : 0.1) + Math.atan2(target.cardPos[0], target.cardPos[2]),
          flipFaceUp: cardCode !== null,
          elapsed: 0,
          duration: 0.48,
          delay,
        });
        delay += 0.09;
      }
    }
  }

  triggerStreetDeal(newCards: string[], startIndex: number): void {
    this.mood = 'deal';
    this.moodTimer = 0;
    this.moodDuration = 0.95;
    this.dTorsoYaw.velocity += 5.2;

    for (let i = 0; i < newCards.length; i++) {
      const slot = startIndex + i;
      const cx = (slot - 2) * 0.94;
      this.flyingCards.push({
        id: this.nextPropId++,
        code: newCards[i]!,
        startPos: [DEALER_WORLD_POS[0] + 0.4, 0.82, DEALER_WORLD_POS[2] + 0.55],
        endPos: [cx, 0.055, -0.25],
        startYaw: 0.5,
        endYaw: 0,
        flipFaceUp: true,
        elapsed: 0,
        duration: 0.44,
        delay: i * 0.11,
      });
    }
  }

  triggerFreakout(caption: string, spawnTokenBricks: number, actingSeatIdx?: number): void {
    this.mood = 'freakout';
    this.moodTimer = 0;
    this.moodDuration = 2.1;
    this.dealerSpeech = caption;
    this.dealerSpeechTimer = 3.0;

    // Dramatic backwards shock + visor cap launch!
    this.dTorsoPitch.velocity -= 11.5;
    this.dBounceY.velocity += 3.8;
    this.visorVelY = Math.max(this.visorVelY, 5.8);
    this.visorSpinP = 9.5;
    this.visorSpinR = (Math.random() > 0.5 ? 1 : -1) * 7.2;
    this.visorCrookedRoll = (Math.random() > 0.5 ? 1 : -1) * 0.24;

    this.cameraShake = Math.min(1.0, this.cameraShake + (spawnTokenBricks > 0 ? 0.72 : 0.46));
    this.cameraZoomPunch = Math.min(0.85, this.cameraZoomPunch + 0.45);

    if (actingSeatIdx !== undefined && actingSeatIdx >= 0 && actingSeatIdx < 8) {
      this.seatReactKind[actingSeatIdx] = 'allin';
      this.seatReactTimer[actingSeatIdx] = 2.0;
      this.seatBounce[actingSeatIdx]!.velocity += 4.2;
    }

    if (spawnTokenBricks > 0) {
      this.spawnTokenRain(spawnTokenBricks);
    }
    this.spawnSparks([0, 0.65, 0.45], spawnTokenBricks > 0 ? 28 : 16, [1.0, 0.85, 0.28]);
  }

  triggerFoldSigh(caption: string, foldedSeatIdx?: number): void {
    this.mood = 'fold_sigh';
    this.moodTimer = 0;
    this.moodDuration = 1.4;
    this.dealerSpeech = caption;
    this.dealerSpeechTimer = 2.0;
    this.dHeadRoll.velocity += 5.0;

    if (foldedSeatIdx !== undefined && foldedSeatIdx >= 0 && foldedSeatIdx < 8) {
      this.seatReactKind[foldedSeatIdx] = 'fold';
      this.seatReactTimer[foldedSeatIdx] = 1.6;
    }
  }

  triggerShowdownSweep(winnerPos: Vec3, winnerSeatIndices: number[], caption: string): void {
    this.mood = 'showdown_sweep';
    this.moodTimer = 0;
    this.moodDuration = 3.2;
    this.sweepTargetPos = [...winnerPos];
    this.dealerSpeech = caption;
    this.dealerSpeechTimer = 3.6;

    // Sweep settled golden token bricks toward the winner!
    for (const b of this.tokenBricks) {
      b.sweepTarget = [winnerPos[0] * 0.68, 0.14, winnerPos[2] * 0.68];
      b.sweepProgress = 0;
    }

    for (const idx of winnerSeatIndices) {
      if (idx >= 0 && idx < 8) {
        this.seatReactKind[idx] = 'win';
        this.seatReactTimer[idx] = 3.2;
        this.seatBounce[idx]!.velocity += 5.0;
      }
    }
    this.spawnSparks([winnerPos[0] * 0.65, 0.75, winnerPos[2] * 0.65], 34, [0.99, 0.84, 0.35]);
  }

  tossChips(fromPos: Vec3, toPos: Vec3, count = 4): void {
    const palette: Array<[number, number, number]> = [
      [0.9, 0.24, 0.24],
      [0.18, 0.56, 0.92],
      [0.2, 0.74, 0.42],
      [0.95, 0.76, 0.22],
    ];
    for (let i = 0; i < count; i++) {
      this.chipTosses.push({
        id: this.nextPropId++,
        color: palette[i % palette.length]!,
        startPos: [fromPos[0], 0.45, fromPos[2]],
        endPos: [
          toPos[0] + (Math.random() - 0.5) * 0.45,
          0.08 + i * 0.04,
          toPos[2] + (Math.random() - 0.5) * 0.35,
        ],
        elapsed: -i * 0.04,
        duration: 0.34,
      });
    }
  }

  spawnTokenRain(count: number): void {
    const maxBricks = 16;
    const toAdd = Math.min(count, Math.max(2, maxBricks - this.tokenBricks.length));
    for (let i = 0; i < toAdd; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.2 + Math.random() * 1.15;
      this.tokenBricks.push({
        id: this.nextPropId++,
        x: Math.cos(ang) * rad,
        y: 3.4 + i * 0.45 + Math.random() * 0.7,
        z: 0.55 + Math.sin(ang) * rad * 0.6,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -1.4 - Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 0.7,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        vrx: (Math.random() - 0.5) * 8,
        vry: (Math.random() - 0.5) * 8,
        vrz: (Math.random() - 0.5) * 6,
        settled: false,
        sweepTarget: null,
        sweepProgress: 0,
        glowPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  syncTokenBrickCount(desiredBricks: number): void {
    const target = clamp(desiredBricks, 0, 14);
    if (target === 0) {
      this.tokenBricks = [];
      return;
    }
    if (this.tokenBricks.length < target) {
      this.spawnTokenRain(target - this.tokenBricks.length);
    } else if (this.tokenBricks.length > target + 4) {
      this.tokenBricks.length = target;
    }
  }

  private spawnSparks(origin: Vec3, count: number, color: [number, number, number]): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.8;
      this.sparks.push({
        x: origin[0] + (Math.random() - 0.5) * 0.4,
        y: origin[1] + Math.random() * 0.3,
        z: origin[2] + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(a) * spd,
        vy: 1.6 + Math.random() * 2.8,
        vz: Math.sin(a) * spd,
        color,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        size: 0.05 + Math.random() * 0.06,
      });
    }
  }

  step(
    rawDt: number,
    lookTargetPos: Vec3 | null,
    seatStates: Array<{ seatIdx: number; isActing: boolean; folded: boolean; allIn: boolean } | null>,
  ): void {
    const dt = clamp(rawDt, 0.001, 0.05);
    this.time += dt;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.1);
    this.cameraZoomPunch = Math.max(0, this.cameraZoomPunch - dt * 1.9);

    if (this.dealerSpeechTimer > 0) {
      this.dealerSpeechTimer -= dt;
      if (this.dealerSpeechTimer <= 0) this.dealerSpeech = null;
    }

    if (this.mood !== 'idle') {
      this.moodTimer += dt;
      if (this.moodTimer >= this.moodDuration) {
        this.mood = 'idle';
        this.moodTimer = 0;
      }
    }

    // Desired dealer targets per comedic mood
    let targetYaw = 0;
    if (lookTargetPos) {
      targetYaw = clamp(Math.atan2(lookTargetPos[0] - DEALER_WORLD_POS[0], lookTargetPos[2] - DEALER_WORLD_POS[2]), -0.75, 0.75);
    }

    let targetPitch = 0.08 + Math.sin(this.time * 2.1) * 0.03;
    let targetRoll = Math.sin(this.time * 1.4) * 0.05;
    let targetBounce = Math.sin(this.time * 2.8) * 0.035;
    let headPitchT = 0.14;
    let headRollT = Math.sin(this.time * 1.7) * 0.08;
    let headYawT = targetYaw * 0.7;

    let lhTarget: Vec3 = [-0.82, 0.32 + Math.sin(this.time * 2.5) * 0.04, DEALER_WORLD_POS[2] + 0.92];
    let rhTarget: Vec3 = [0.82, 0.32 + Math.cos(this.time * 2.5) * 0.04, DEALER_WORLD_POS[2] + 0.92];

    if (this.mood === 'deal') {
      const p = this.moodTimer / Math.max(0.1, this.moodDuration);
      const whip = Math.sin(p * Math.PI * 5);
      targetYaw = whip * 0.55;
      targetPitch = 0.28 + Math.abs(whip) * 0.18;
      targetBounce = Math.abs(whip) * 0.12;
      rhTarget = [0.65 + whip * 0.95, 0.78 + Math.cos(p * 18) * 0.25, DEALER_WORLD_POS[2] + 1.15 + Math.abs(whip) * 0.45];
      lhTarget = [-0.75, 0.58, DEALER_WORLD_POS[2] + 0.95];
    } else if (this.mood === 'faceplant') {
      const p = this.moodTimer / Math.max(0.1, this.moodDuration);
      if (p < 0.48) {
        // Whoops! Over-leans and almost bonks face into the green felt!
        targetPitch = 0.95;
        targetRoll = Math.sin(this.time * 16) * 0.22;
        headPitchT = 0.55;
        lhTarget = [-0.95, 0.14, DEALER_WORLD_POS[2] + 1.38];
        rhTarget = [0.95, 0.14, DEALER_WORLD_POS[2] + 1.38];
      } else {
        // Scramble back up flailing arms!
        targetPitch = -0.18;
        targetBounce = 0.18;
        lhTarget = [-1.1, 1.25 + Math.sin(this.time * 22) * 0.25, DEALER_WORLD_POS[2] + 0.65];
        rhTarget = [1.1, 1.25 + Math.cos(this.time * 22) * 0.25, DEALER_WORLD_POS[2] + 0.65];
      }
    } else if (this.mood === 'freakout') {
      const wave = Math.sin(this.time * 22);
      targetPitch = -0.52;
      targetRoll = wave * 0.24;
      targetBounce = 0.15 + Math.abs(wave) * 0.12;
      headPitchT = -0.35;
      headRollT = -wave * 0.35;
      lhTarget = [-1.05 + wave * 0.42, 2.05 + Math.cos(this.time * 20) * 0.22, DEALER_WORLD_POS[2] + 0.25];
      rhTarget = [1.05 + wave * 0.42, 2.05 - Math.cos(this.time * 20) * 0.22, DEALER_WORLD_POS[2] + 0.25];
    } else if (this.mood === 'fold_sigh') {
      targetPitch = 0.24;
      targetBounce = -0.08;
      headRollT = 0.52;
      headPitchT = 0.25;
      lhTarget = [-1.42, 0.95, DEALER_WORLD_POS[2] + 0.72];
      rhTarget = [1.42, 0.95, DEALER_WORLD_POS[2] + 0.72];
    } else if (this.mood === 'showdown_sweep') {
      const p = this.moodTimer / Math.max(0.1, this.moodDuration);
      if (p < 0.42) {
        // Big clumsy push sweep toward winner
        const s = clamp(p / 0.42, 0, 1);
        targetPitch = 0.45;
        targetYaw = clamp(Math.atan2(this.sweepTargetPos[0], this.sweepTargetPos[2] - DEALER_WORLD_POS[2]), -0.8, 0.8);
        const sx = lerp(0, this.sweepTargetPos[0] * 0.38, s);
        const sz = lerp(DEALER_WORLD_POS[2] + 0.9, DEALER_WORLD_POS[2] + 1.85, s);
        lhTarget = [sx - 0.65, 0.22, sz];
        rhTarget = [sx + 0.65, 0.22, sz];
      } else {
        // Silly Human: Fall Flat victory wiggle dance!
        const w = Math.sin(this.time * 13);
        const w2 = Math.cos(this.time * 13);
        targetRoll = w * 0.32;
        targetYaw = w * 0.35;
        targetBounce = Math.abs(w) * 0.24;
        headRollT = -w * 0.4;
        lhTarget = [-1.15, 1.45 + w * 0.5, DEALER_WORLD_POS[2] + 0.45];
        rhTarget = [1.15, 1.45 - w * 0.5, DEALER_WORLD_POS[2] + 0.45 + w2 * 0.2];
      }
    }

    // Step dealer soft-body springs (looser damping = squishier Human: Fall Flat wobble!)
    stepSpring(this.dTorsoPitch, targetPitch, 55, 6.2, dt);
    stepSpring(this.dTorsoRoll, targetRoll, 50, 5.5, dt);
    stepSpring(this.dTorsoYaw, targetYaw, 48, 6.5, dt);
    stepSpring(this.dBounceY, targetBounce, 68, 6.4, dt);
    stepSpring(this.dHeadPitch, headPitchT, 42, 4.6, dt);
    stepSpring(this.dHeadRoll, headRollT, 38, 4.2, dt);
    stepSpring(this.dHeadYaw, headYawT, 46, 5.2, dt);

    // Visor cap jump & tumble physics
    if (this.visorOffsetY > 0 || this.visorVelY > 0) {
      this.visorVelY -= 14.5 * dt;
      this.visorOffsetY += this.visorVelY * dt;
      this.visorPitch += this.visorSpinP * dt;
      this.visorRoll += this.visorSpinR * dt;
      if (this.visorOffsetY <= 0) {
        this.visorOffsetY = 0;
        if (Math.abs(this.visorVelY) > 1.2) {
          this.visorVelY = -this.visorVelY * 0.32;
          this.visorSpinP *= 0.4;
          this.visorSpinR *= 0.4;
        } else {
          this.visorVelY = 0;
          this.visorSpinP = 0;
          this.visorSpinR = 0;
        }
      }
    } else {
      this.visorPitch = lerp(this.visorPitch, 0, clamp(dt * 5, 0, 1));
      this.visorRoll = lerp(this.visorRoll, this.visorCrookedRoll, clamp(dt * 4, 0, 1));
      this.visorCrookedRoll = lerp(this.visorCrookedRoll, 0, clamp(dt * 0.35, 0, 1));
    }

    // Noodle arms follow targets with floppy inertia
    this.stepArm(this.dLeftArm, [DEALER_WORLD_POS[0] - 0.56, 1.05, DEALER_WORLD_POS[2] + 0.05], lhTarget, dt);
    this.stepArm(this.dRightArm, [DEALER_WORLD_POS[0] + 0.56, 1.05, DEALER_WORLD_POS[2] + 0.05], rhTarget, dt);

    // Step seated clay characters
    for (let i = 0; i < 8; i++) {
      const s = seatStates[i];
      if (this.seatReactTimer[i]! > 0) {
        this.seatReactTimer[i]! -= dt;
        if (this.seatReactTimer[i]! <= 0) this.seatReactKind[i] = 'none';
      }
      const react = this.seatReactKind[i]!;
      const phase = this.time * 2.3 + i * 1.13;
      let bT = Math.sin(phase) * 0.03;
      let pT = 0.06;
      let hrT = Math.sin(phase * 0.7) * 0.08;
      let armT = 0;

      if (s?.folded || react === 'fold') {
        pT = 0.42;
        bT = -0.09;
        hrT = 0.32;
      } else if (react === 'win') {
        bT = Math.abs(Math.sin(this.time * 11 + i)) * 0.32;
        armT = 1.0;
        hrT = Math.sin(this.time * 12) * 0.25;
      } else if (s?.allIn || react === 'allin') {
        pT = -0.22;
        bT = 0.14;
        armT = 0.95;
      } else if (s?.isActing) {
        pT = 0.24 + Math.sin(this.time * 5.2) * 0.05;
        bT = 0.08 + Math.sin(this.time * 6.5) * 0.05;
        armT = 0.32;
      }

      stepSpring(this.seatBounce[i]!, bT, 58, 6.0, dt);
      stepSpring(this.seatPitch[i]!, pT, 45, 5.5, dt);
      stepSpring(this.seatHeadRoll[i]!, hrT, 34, 4.2, dt);
      stepSpring(this.seatArmLift[i]!, armT, 44, 5.0, dt);

      // AI antenna spring lag
      stepSpring(this.seatAntennaX[i]!, -this.seatHeadRoll[i]!.value * 0.45 + Math.sin(this.time * 6 + i) * 0.08, 65, 3.8, dt);
      stepSpring(this.seatAntennaZ[i]!, -this.seatPitch[i]!.value * 0.35 + Math.cos(this.time * 5.2 + i) * 0.07, 65, 3.8, dt);
    }

    // Step flying cards
    for (let i = this.flyingCards.length - 1; i >= 0; i--) {
      const c = this.flyingCards[i]!;
      c.elapsed += dt;
      if (c.elapsed >= c.delay + c.duration + 0.06) {
        this.flyingCards.splice(i, 1);
      }
    }

    // Step tossed chips
    for (let i = this.chipTosses.length - 1; i >= 0; i--) {
      const ch = this.chipTosses[i]!;
      ch.elapsed += dt;
      if (ch.elapsed >= ch.duration) {
        this.chipTosses.splice(i, 1);
      }
    }

    // Step golden Token prize bricks (gravity + felt bounce + sweep!)
    for (let i = this.tokenBricks.length - 1; i >= 0; i--) {
      const b = this.tokenBricks[i]!;
      b.glowPhase += dt * 4.2;
      if (b.sweepTarget) {
        b.sweepProgress = Math.min(1, b.sweepProgress + dt * 1.45);
        const ease = 1 - Math.pow(1 - b.sweepProgress, 3);
        b.x = lerp(b.x, b.sweepTarget[0], ease * 0.14);
        b.z = lerp(b.z, b.sweepTarget[2], ease * 0.14);
        b.y = 0.12 + Math.sin(b.sweepProgress * Math.PI) * 0.35;
        b.ry += dt * 5;
        if (b.sweepProgress >= 1) {
          this.tokenBricks.splice(i, 1);
        }
        continue;
      }

      if (!b.settled) {
        b.vy -= 14.5 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.rx += b.vrx * dt;
        b.ry += b.vry * dt;
        b.rz += b.vrz * dt;

        // Keep bricks on the felt oval
        b.x = clamp(b.x, -2.4, 2.4);
        b.z = clamp(b.z, -0.35, 1.55);

        const floorY = 0.12;
        if (b.y <= floorY) {
          b.y = floorY;
          if (Math.abs(b.vy) > 1.35) {
            b.vy = -b.vy * 0.38;
            b.vx *= 0.65;
            b.vz *= 0.65;
            b.vrx *= 0.45;
            b.vrz *= 0.45;
            this.cameraShake = Math.min(0.85, this.cameraShake + 0.08);
          } else {
            b.vy = 0;
            b.vx = 0;
            b.vz = 0;
            b.rx = 0;
            b.rz = 0;
            b.settled = true;
          }
        }
      }
    }

    // Step sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i]!;
      sp.life += dt;
      sp.vy -= 6.5 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      if (sp.life >= sp.maxLife || sp.y < 0) {
        this.sparks.splice(i, 1);
      }
    }
  }

  private stepArm(arm: NoodleArmSprings, shoulder: Vec3, handTarget: Vec3, dt: number): void {
    stepSpring(arm.handX, handTarget[0], 54, 5.4, dt);
    stepSpring(arm.handY, handTarget[1], 54, 5.4, dt);
    stepSpring(arm.handZ, handTarget[2], 54, 5.4, dt);

    // Floppy elbow droops under gravity between shoulder and hand
    const midX = (shoulder[0] + arm.handX.value) * 0.5 + (shoulder[0] < 0 ? -0.18 : 0.18);
    const midY = (shoulder[1] + arm.handY.value) * 0.5 - 0.24;
    const midZ = (shoulder[2] + arm.handZ.value) * 0.5 + 0.14;
    stepSpring(arm.elbowX, midX, 68, 6.2, dt);
    stepSpring(arm.elbowY, midY, 68, 6.2, dt);
    stepSpring(arm.elbowZ, midZ, 68, 6.2, dt);
  }

  getDealerPose(): DealerPose {
    const baseY = 0.64 + this.dBounceY.value;
    const tx = DEALER_WORLD_POS[0];
    const ty = baseY;
    const tz = DEALER_WORLD_POS[2];

    const pitch = this.dTorsoPitch.value;
    const roll = this.dTorsoRoll.value;
    const yaw = this.dTorsoYaw.value;

    const headOffsetZ = Math.sin(pitch) * 0.72;
    const headOffsetX = Math.sin(roll) * 0.55;
    const headY = ty + 0.74 * Math.cos(pitch);
    const headPos: Vec3 = [tx + headOffsetX, Math.max(0.42, headY), tz + headOffsetZ];

    const visorPos: Vec3 = [
      headPos[0] + Math.sin(this.dHeadRoll.value) * 0.12,
      headPos[1] + 0.27 + this.visorOffsetY,
      headPos[2] + 0.08,
    ];

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const leftShoulder: Vec3 = [tx - 0.52 * cosY, ty + 0.34, tz + 0.52 * sinY + headOffsetZ * 0.45];
    const rightShoulder: Vec3 = [tx + 0.52 * cosY, ty + 0.34, tz - 0.52 * sinY + headOffsetZ * 0.45];

    return {
      pos: [tx, ty, tz],
      torsoPitch: pitch,
      torsoRoll: roll,
      torsoYaw: yaw,
      torsoBounceY: this.dBounceY.value,
      headPos,
      headPitch: pitch * 0.6 + this.dHeadPitch.value,
      headRoll: roll * 0.5 + this.dHeadRoll.value,
      headYaw: yaw + this.dHeadYaw.value,
      visorPos,
      visorPitch: this.dHeadPitch.value + this.visorPitch,
      visorRoll: this.dHeadRoll.value + this.visorRoll,
      visorYaw: yaw + this.dHeadYaw.value,
      leftShoulder,
      leftElbow: [this.dLeftArm.elbowX.value, this.dLeftArm.elbowY.value, this.dLeftArm.elbowZ.value],
      leftHand: [this.dLeftArm.handX.value, this.dLeftArm.handY.value, this.dLeftArm.handZ.value],
      rightShoulder,
      rightElbow: [this.dRightArm.elbowX.value, this.dRightArm.elbowY.value, this.dRightArm.elbowZ.value],
      rightHand: [this.dRightArm.handX.value, this.dRightArm.handY.value, this.dRightArm.handZ.value],
      mouthOpen: this.mood === 'freakout' || this.mood === 'faceplant' ? 1 : this.mood === 'showdown_sweep' ? 0.6 : 0,
      eyeSquint: this.mood === 'fold_sigh' ? 1 : 0,
    };
  }

  getSeatPose(seatIdx: number, mySeatIdx: number | null, maxSeats = 8): SeatClayPose {
    const anchor = getSeatWorldAnchor(seatIdx, mySeatIdx, maxSeats);
    const bounce = this.seatBounce[seatIdx]?.value ?? 0;
    const pitch = this.seatPitch[seatIdx]?.value ?? 0;
    const headRoll = this.seatHeadRoll[seatIdx]?.value ?? 0;
    const armLift = this.seatArmLift[seatIdx]?.value ?? 0;
    const antX = this.seatAntennaX[seatIdx]?.value ?? 0;
    const antZ = this.seatAntennaZ[seatIdx]?.value ?? 0;

    const fx = Math.sin(anchor.facingYaw);
    const fz = Math.cos(anchor.facingYaw);
    const rx = Math.cos(anchor.facingYaw);
    const rz = -Math.sin(anchor.facingYaw);

    const torsoPos: Vec3 = [anchor.pos[0], 0.42 + bounce, anchor.pos[2]];
    const headPos: Vec3 = [
      torsoPos[0] + fx * Math.sin(pitch) * 0.45,
      torsoPos[1] + 0.64 * Math.cos(pitch),
      torsoPos[2] + fz * Math.sin(pitch) * 0.45,
    ];

    const ls: Vec3 = [torsoPos[0] - rx * 0.36, torsoPos[1] + 0.24, torsoPos[2] - rz * 0.36];
    const rs: Vec3 = [torsoPos[0] + rx * 0.36, torsoPos[1] + 0.24, torsoPos[2] + rz * 0.36];

    const wave = armLift > 0.6 ? Math.sin(this.time * 14 + seatIdx) * 0.2 : 0;
    const lh: Vec3 = [
      ls[0] + fx * (0.48 - armLift * 0.28) - rx * (0.14 + armLift * 0.18),
      ls[1] - 0.18 + armLift * 0.78 + wave,
      ls[2] + fz * (0.48 - armLift * 0.28) - rz * (0.14 + armLift * 0.18),
    ];
    const rh: Vec3 = [
      rs[0] + fx * (0.48 - armLift * 0.28) + rx * (0.14 + armLift * 0.18),
      rs[1] - 0.18 + armLift * 0.78 - wave,
      rs[2] + fz * (0.48 - armLift * 0.28) + rz * (0.14 + armLift * 0.18),
    ];

    const le: Vec3 = [(ls[0] + lh[0]) * 0.5 - rx * 0.12, (ls[1] + lh[1]) * 0.5 - 0.14, (ls[2] + lh[2]) * 0.5 - rz * 0.12];
    const re: Vec3 = [(rs[0] + rh[0]) * 0.5 + rx * 0.12, (rs[1] + rh[1]) * 0.5 - 0.14, (rs[2] + rh[2]) * 0.5 + rz * 0.12];

    const antennaTip: Vec3 = [headPos[0] + antX * 0.65, headPos[1] + 0.68, headPos[2] + antZ * 0.65];

    return {
      seatIdx,
      worldPos: anchor.pos,
      facingYaw: anchor.facingYaw,
      torsoPos,
      torsoPitch: pitch,
      torsoRoll: headRoll * 0.35,
      headPos,
      headPitch: pitch * 0.5,
      headRoll,
      headYaw: anchor.facingYaw,
      leftShoulder: ls,
      leftElbow: le,
      leftHand: lh,
      rightShoulder: rs,
      rightElbow: re,
      rightHand: rh,
      antennaTip,
      antennaGlow: 0.65 + 0.35 * Math.sin(this.time * 4.6 + seatIdx * 1.3),
      bounceY: bounce,
    };
  }
}
