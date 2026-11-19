import {
  CheckpointDef,
  CoinDef,
  LevelDef,
  TrackSegmentDef,
  TrackSegmentType,
} from './types';

class TrackBuilder {
  public x = 0;
  public y = 30;
  public z = 0;
  public rotY = 0;
  public segments: TrackSegmentDef[] = [];
  public checkpoints: CheckpointDef[] = [];
  public coins: CoinDef[] = [];
  private segCounter = 0;
  private cpCounter = 0;

  private fwd(): [number, number] {
    return [-Math.sin(this.rotY), -Math.cos(this.rotY)];
  }

  private right(): [number, number] {
    return [Math.cos(this.rotY), -Math.sin(this.rotY)];
  }

  public addStraight(
    type: TrackSegmentType,
    length: number,
    width: number,
    opts?: {
      pitch?: number;
      roll?: number;
      guardRails?: boolean;
      color?: string;
      coins?: number;
      coinOffsetX?: number;
      thickness?: number;
    }
  ): this {
    const pitch = opts?.pitch ?? 0;
    const thickness = opts?.thickness ?? (type === 'floating_platform' ? 3.2 : 0.7);
    const [fx, fz] = this.fwd();
    const [rx, rz] = this.right();

    const horizLen = length * Math.cos(pitch);
    const vertLen = length * Math.sin(pitch);

    const cx = this.x + fx * (horizLen * 0.5);
    const cy = this.y + vertLen * 0.5 - thickness * 0.5 * Math.cos(pitch);
    const cz = this.z + fz * (horizLen * 0.5);

    this.segments.push({
      id: `seg_${this.segCounter++}`,
      type,
      position: [cx, cy, cz],
      rotationY: this.rotY,
      pitch,
      roll: opts?.roll ?? 0,
      width,
      length: length + 0.35, // Slight overlap prevents micro-seams
      thickness,
      guardRails: opts?.guardRails ?? (type === 'wooden_bridge' || type === 'circular_track'),
      color: opts?.color,
    });

    if (opts?.coins && opts.coins > 0) {
      const count = opts.coins;
      const lat = opts.coinOffsetX ?? 0;
      for (let i = 0; i < count; i++) {
        const t = (i + 1) / (count + 1);
        this.coins.push({
          position: [
            this.x + fx * (horizLen * t) + rx * lat,
            this.y + vertLen * t + 1.35,
            this.z + fz * (horizLen * t) + rz * lat,
          ],
        });
      }
    }

    this.x += fx * horizLen;
    this.y += vertLen;
    this.z += fz * horizLen;
    return this;
  }

  public addCurve(
    type: TrackSegmentType,
    radius: number,
    angleDeg: number, // positive = turns left, negative = turns right
    width: number,
    steps = 10,
    opts?: {
      elevationDelta?: number;
      bankRad?: number;
      guardRails?: boolean;
      coins?: number;
      color?: string;
    }
  ): this {
    const totalRad = (angleDeg * Math.PI) / 180;
    const stepRad = totalRad / steps;
    const stepLen = Math.abs(radius * stepRad) + 1.1;
    const elevStep = (opts?.elevationDelta ?? 0) / steps;
    const pitch = Math.atan2(elevStep, Math.max(0.1, Math.abs(radius * stepRad)));
    const bank = opts?.bankRad ?? (angleDeg > 0 ? 0.08 : -0.08);
    const coinEvery = opts?.coins ? Math.max(1, Math.floor(steps / opts.coins)) : 0;

    for (let i = 0; i < steps; i++) {
      this.rotY += stepRad * 0.5;
      this.addStraight(type, stepLen, width, {
        pitch,
        roll: bank,
        guardRails: opts?.guardRails ?? true,
        color: opts?.color,
        coins: coinEvery > 0 && i % coinEvery === 0 ? 1 : 0,
      });
      this.rotY += stepRad * 0.5;
    }
    return this;
  }

  public addJumpGap(
    gapDistance: number,
    dropY: number,
    arcPeakHeight = 4.5,
    coinCount = 3
  ): this {
    const [fx, fz] = this.fwd();
    if (coinCount > 0) {
      for (let i = 0; i < coinCount; i++) {
        const t = (i + 1) / (coinCount + 1);
        const parabola = 4 * t * (1 - t) * arcPeakHeight;
        this.coins.push({
          position: [
            this.x + fx * (gapDistance * t),
            this.y + dropY * t + parabola + 1.5,
            this.z + fz * (gapDistance * t),
          ],
        });
      }
    }
    this.x += fx * gapDistance;
    this.y += dropY;
    this.z += fz * gapDistance;
    return this;
  }

  public addMovingPlatform(
    length: number,
    width: number,
    axis: 'x' | 'y' | 'z',
    range: number,
    speed: number,
    phase = 0,
    coins = 2
  ): this {
    const [fx, fz] = this.fwd();
    const thickness = 1.0;
    const cx = this.x + fx * (length * 0.5);
    const cy = this.y - thickness * 0.5;
    const cz = this.z + fz * (length * 0.5);

    this.segments.push({
      id: `seg_${this.segCounter++}`,
      type: 'moving_platform',
      position: [cx, cy, cz],
      rotationY: this.rotY,
      pitch: 0,
      roll: 0,
      width,
      length,
      thickness,
      guardRails: false,
      moveAxis: axis,
      moveRange: range,
      moveSpeed: speed,
      movePhase: phase,
    });

    for (let i = 0; i < coins; i++) {
      const t = (i + 1) / (coins + 1);
      this.coins.push({
        position: [this.x + fx * (length * t), this.y + 1.5, this.z + fz * (length * t)],
      });
    }

    this.x += fx * length;
    this.z += fz * length;
    return this;
  }

  public addLoop(radius = 12, width = 8.4, lateralOffset = 7.2): this {
    const [fx, fz] = this.fwd();
    const [rx, rz] = this.right();

    // Automatic boost pad approach so player always has clean loop momentum
    this.addStraight('boost_pad', 16, width, { guardRails: true, coins: 2 });

    // Record loop segment centered at entry point
    this.segments.push({
      id: `seg_${this.segCounter++}`,
      type: 'loop_track',
      position: [this.x, this.y, this.z],
      rotationY: this.rotY,
      width,
      length: 2 * Math.PI * radius,
      thickness: 0.7,
      loopRadius: radius,
      loopLateralOffset: lateralOffset,
    });

    // Place coins around the inside top arc of the loop
    const loopCoins = 6;
    for (let i = 1; i <= loopCoins; i++) {
      const theta = (i / (loopCoins + 1)) * Math.PI * 2;
      const forwardDist = Math.sin(theta) * radius;
      const upDist = (1 - Math.cos(theta)) * radius;
      const latDist = (theta / (Math.PI * 2)) * lateralOffset;
      // Offset inward toward loop center by 1.35m
      const inForward = -Math.sin(theta) * 1.4;
      const inUp = Math.cos(theta) * 1.4;
      this.coins.push({
        position: [
          this.x + fx * (forwardDist + inForward) + rx * latDist,
          this.y + upDist + inUp,
          this.z + fz * (forwardDist + inForward) + rz * latDist,
        ],
      });
    }

    // Shift cursor laterally by lateralOffset for the exit track
    this.x += rx * lateralOffset + fx * 1.5;
    this.z += rz * lateralOffset + fz * 1.5;
    return this;
  }

  public addCheckpoint(width = 10): this {
    this.checkpoints.push({
      id: this.cpCounter++,
      position: [this.x, this.y, this.z],
      rotationY: this.rotY,
      width,
    });
    return this;
  }

  public buildFinish(width = 11): { position: [number, number, number]; rotationY: number; width: number } {
    const [fx, fz] = this.fwd();
    const finPos: [number, number, number] = [this.x + fx * 8, this.y, this.z + fz * 8];
    this.addStraight('floating_platform', 26, width + 5, { guardRails: false });
    return { position: finPos, rotationY: this.rotY, width };
  }
}

function buildLevel1(): LevelDef {
  const b = new TrackBuilder();
  b.y = 34;
  b.addStraight('floating_platform', 24, 14, { guardRails: false, coins: 2 })
    .addStraight('wooden_bridge', 36, 9.8, { guardRails: true, coins: 4 })
    .addStraight('boost_pad', 14, 9.8, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 16, 9.8, { pitch: 0.21, guardRails: false, coins: 2 })
    .addJumpGap(11, -1.8, 3.6, 3)
    .addStraight('floating_platform', 30, 15, { guardRails: false, coins: 2 })
    .addCheckpoint(12)
    .addCurve('wooden_bridge', 38, -70, 9.8, 10, { elevationDelta: 2.5, coins: 5 })
    .addStraight('wooden_bridge', 26, 9.8, { pitch: 0.08, guardRails: true, coins: 3 })
    .addStraight('boost_pad', 18, 9.8, { guardRails: true, coins: 2 })
    .addStraight('wooden_bridge', 28, 10.2, { guardRails: true, coins: 3 });
  const finish = b.buildFinish(12);

  return {
    id: 1,
    name: 'Timber Ridge',
    subtitle: 'Elevated wooden bridges above the clouds & alpine jump',
    difficulty: 'Beginner',
    timeLimit: 75,
    parTimeGold: 27,
    parTimeSilver: 40,
    rewardCoins: 120,
    skyTopColor: '#2476D4',
    skyHorizonColor: '#CBE8FA',
    startPosition: [0, 34.1, -6],
    startRotationY: 0,
    fallY: 6,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel2(): LevelDef {
  const b = new TrackBuilder();
  b.y = 36;
  b.addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addStraight('wooden_bridge', 26, 9.2, { coins: 2 })
    .addCurve('circular_track', 32, 150, 9.6, 14, { elevationDelta: 4, coins: 6 })
    .addCheckpoint(10)
    .addStraight('boost_pad', 18, 9.2, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 18, 9.2, { pitch: 0.26, guardRails: false, coins: 2 })
    .addJumpGap(18, -2.5, 5.2, 4)
    .addStraight('floating_platform', 26, 14, { guardRails: false, coins: 2 })
    .addCurve('circular_track', 30, -110, 9.2, 11, { elevationDelta: -3, coins: 4 })
    .addStraight('wooden_bridge', 26, 9.2, { coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 2,
    name: 'Cloud Spiral',
    subtitle: 'Circular wooden skyways & sweeping banked bends',
    difficulty: 'Beginner',
    timeLimit: 85,
    parTimeGold: 32,
    parTimeSilver: 45,
    rewardCoins: 150,
    skyTopColor: '#2475CF',
    skyHorizonColor: '#D0EBFC',
    startPosition: [0, 36.1, -6],
    startRotationY: 0,
    fallY: 8,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel3(): LevelDef {
  const b = new TrackBuilder();
  b.y = 40;
  b.addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addStraight('wooden_bridge', 28, 8.8, { pitch: 0.1, coins: 3 })
    .addStraight('steep_ramp', 16, 8.8, { pitch: 0.28, guardRails: false, coins: 2 })
    .addJumpGap(20, -2, 5.5, 4)
    .addStraight('floating_platform', 26, 14, { guardRails: false, coins: 2 })
    .addCheckpoint(11)
    .addCurve('sky_road', 34, -90, 9.0, 10, { guardRails: true, coins: 4 })
    .addStraight('boost_pad', 20, 9.0, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 18, 9.0, { pitch: 0.3, guardRails: false, coins: 2 })
    .addJumpGap(24, -4, 6.4, 4)
    .addStraight('floating_platform', 28, 15, { guardRails: false, coins: 2 })
    .addStraight('wooden_bridge', 24, 9.0, { coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 3,
    name: 'Emerald Arch',
    subtitle: 'Floating alpine islands linked by canyon leaps',
    difficulty: 'Beginner',
    timeLimit: 90,
    parTimeGold: 35,
    parTimeSilver: 48,
    rewardCoins: 180,
    skyTopColor: '#1E70CC',
    skyHorizonColor: '#C5E6F7',
    startPosition: [0, 40.1, -6],
    startRotationY: 0,
    fallY: 10,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel4(): LevelDef {
  const b = new TrackBuilder();
  b.y = 46;
  b.addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addStraight('sky_road', 32, 9.2, { guardRails: true, coins: 3 })
    .addStraight('boost_pad', 20, 9.2, { guardRails: true, coins: 3 })
    .addStraight('steep_ramp', 18, 9.2, { pitch: 0.28, guardRails: false, coins: 2 })
    .addJumpGap(26, -3, 6.8, 4)
    .addStraight('sky_road', 32, 11.5, { guardRails: true, coins: 3 })
    .addCheckpoint(10)
    .addCurve('sky_road', 34, 120, 9.2, 12, { elevationDelta: 5, guardRails: true, coins: 5 })
    .addStraight('boost_pad', 22, 9.2, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 18, 9.2, { pitch: 0.31, guardRails: false })
    .addJumpGap(28, -5, 7.2, 4)
    .addStraight('sky_road', 26, 11.5, { guardRails: true, coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 4,
    name: 'Skyway Express',
    subtitle: 'High-altitude stunt highways & mega boost launches',
    difficulty: 'Intermediate',
    timeLimit: 95,
    parTimeGold: 36,
    parTimeSilver: 52,
    rewardCoins: 210,
    skyTopColor: '#1B66C2',
    skyHorizonColor: '#D4ECFB',
    startPosition: [0, 46.1, -6],
    startRotationY: 0,
    fallY: 12,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel5(): LevelDef {
  const b = new TrackBuilder();
  b.y = 44;
  b.addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addStraight('wooden_bridge', 24, 8.6, { coins: 2 })
    .addMovingPlatform(20, 9.6, 'x', 6.5, 1.05, 0, 3)
    .addStraight('floating_platform', 24, 13, { guardRails: false, coins: 2 })
    .addCheckpoint(11)
    .addStraight('narrow_road', 36, 5.8, { guardRails: false, coins: 4 })
    .addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addMovingPlatform(22, 9.6, 'y', 3.2, 1.2, 1.1, 3)
    .addStraight('boost_pad', 18, 9.0, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 16, 9.0, { pitch: 0.25, guardRails: false })
    .addJumpGap(18, -2, 4.8, 3)
    .addStraight('wooden_bridge', 26, 9.6, { coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 5,
    name: 'Pendulum Pass',
    subtitle: 'Moving sky decks & narrow mountain ridge beams',
    difficulty: 'Intermediate',
    timeLimit: 100,
    parTimeGold: 40,
    parTimeSilver: 56,
    rewardCoins: 240,
    skyTopColor: '#256DBB',
    skyHorizonColor: '#D6ECF8',
    startPosition: [0, 44.1, -6],
    startRotationY: 0,
    fallY: 12,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel6(): LevelDef {
  const b = new TrackBuilder();
  b.y = 48;
  b.addStraight('floating_platform', 24, 13, { guardRails: false, coins: 2 })
    .addStraight('sky_road', 26, 9.0, { guardRails: true, coins: 3 })
    .addLoop(12.5, 8.6, 7.6)
    .addStraight('sky_road', 28, 10.0, { guardRails: true, coins: 3 })
    .addCheckpoint(10)
    .addCurve('circular_track', 32, -165, 9.2, 15, { elevationDelta: 4, coins: 6 })
    .addStraight('boost_pad', 18, 9.2, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 18, 9.2, { pitch: 0.29, guardRails: false })
    .addJumpGap(24, -3.5, 6.2, 4)
    .addStraight('floating_platform', 24, 14, { guardRails: false, coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 6,
    name: 'Cyclone Loop',
    subtitle: '360-degree vertical stunt loop & spiral timber turn',
    difficulty: 'Intermediate',
    timeLimit: 105,
    parTimeGold: 42,
    parTimeSilver: 58,
    rewardCoins: 280,
    skyTopColor: '#1E5DB8',
    skyHorizonColor: '#CCE4F9',
    startPosition: [0, 48.1, -6],
    startRotationY: 0,
    fallY: 14,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel7(): LevelDef {
  const b = new TrackBuilder();
  b.y = 52;
  b.addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addStraight('narrow_road', 34, 5.4, { guardRails: false, coins: 4 })
    .addCurve('wooden_bridge', 30, 90, 7.6, 10, { guardRails: true, coins: 4 })
    .addStraight('steep_ramp', 15, 7.8, { pitch: 0.26, guardRails: false, coins: 2 })
    .addJumpGap(16, 1.5, 4.5, 3)
    .addStraight('floating_platform', 24, 13, { guardRails: false, coins: 2 })
    .addCheckpoint(11)
    .addStraight('narrow_road', 38, 5.2, { pitch: -0.06, guardRails: false, coins: 5 })
    .addStraight('boost_pad', 18, 8.2, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 16, 8.2, { pitch: 0.3, guardRails: false })
    .addJumpGap(22, -3, 6.0, 4)
    .addStraight('wooden_bridge', 28, 9.5, { coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 7,
    name: 'Needle Spine',
    subtitle: 'High-altitude narrow beams & precision island landings',
    difficulty: 'Advanced',
    timeLimit: 105,
    parTimeGold: 44,
    parTimeSilver: 60,
    rewardCoins: 320,
    skyTopColor: '#215B9E',
    skyHorizonColor: '#D9E8F5',
    startPosition: [0, 52.1, -6],
    startRotationY: 0,
    fallY: 16,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel8(): LevelDef {
  const b = new TrackBuilder();
  b.y = 56;
  b.addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addCurve('circular_track', 34, -120, 8.8, 12, { elevationDelta: -4, coins: 5 })
    .addStraight('boost_pad', 18, 8.8, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 18, 8.8, { pitch: 0.28, guardRails: false })
    .addJumpGap(24, -4, 6.2, 4)
    .addStraight('floating_platform', 26, 14, { guardRails: false, coins: 2 })
    .addCheckpoint(11)
    .addMovingPlatform(22, 9.2, 'x', 7.5, 1.25, 0.3, 3)
    .addStraight('wooden_bridge', 24, 8.6, { coins: 2 })
    .addCurve('circular_track', 32, 140, 8.6, 13, { elevationDelta: 4, coins: 6 })
    .addStraight('boost_pad', 18, 8.8, { guardRails: true, coins: 2 })
    .addStraight('wooden_bridge', 26, 9.2, { coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 8,
    name: 'Cascade Falls',
    subtitle: 'Floating waterfall chasms & shifting wooden spans',
    difficulty: 'Advanced',
    timeLimit: 110,
    parTimeGold: 48,
    parTimeSilver: 64,
    rewardCoins: 360,
    skyTopColor: '#1969B8',
    skyHorizonColor: '#C2E8F5',
    startPosition: [0, 56.1, -6],
    startRotationY: 0,
    fallY: 18,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel9(): LevelDef {
  const b = new TrackBuilder();
  b.y = 58;
  b.addStraight('floating_platform', 22, 13, { guardRails: false, coins: 2 })
    .addStraight('boost_pad', 20, 8.8, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 18, 8.8, { pitch: 0.31, guardRails: false })
    .addJumpGap(27, -4, 7.0, 4)
    .addStraight('sky_road', 26, 11, { guardRails: true, coins: 3 })
    .addMovingPlatform(20, 9.0, 'x', 7.2, 1.35, 0, 3)
    .addMovingPlatform(20, 9.0, 'x', 7.2, 1.35, Math.PI, 3)
    .addStraight('floating_platform', 24, 13, { guardRails: false, coins: 2 })
    .addCheckpoint(11)
    .addCurve('circular_track', 30, 180, 8.4, 16, { elevationDelta: 6, coins: 7 })
    .addStraight('narrow_road', 32, 5.2, { guardRails: false, coins: 4 })
    .addStraight('boost_pad', 20, 8.8, { guardRails: true, coins: 2 })
    .addStraight('steep_ramp', 18, 8.8, { pitch: 0.3, guardRails: false })
    .addJumpGap(25, -3, 6.5, 4)
    .addStraight('sky_road', 24, 11, { guardRails: true, coins: 2 });
  const finish = b.buildFinish(11);

  return {
    id: 9,
    name: 'Titan Gauntlet',
    subtitle: 'Twin moving bridges, tight helix & double mega jumps',
    difficulty: 'Expert',
    timeLimit: 120,
    parTimeGold: 52,
    parTimeSilver: 70,
    rewardCoins: 420,
    skyTopColor: '#234F9C',
    skyHorizonColor: '#F3D6BD',
    startPosition: [0, 58.1, -6],
    startRotationY: 0,
    fallY: 18,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

function buildLevel10(): LevelDef {
  const b = new TrackBuilder();
  b.y = 62;
  b.addStraight('floating_platform', 24, 13, { guardRails: false, coins: 2 })
    .addStraight('wooden_bridge', 24, 8.6, { coins: 2 })
    .addLoop(13, 8.6, 7.8)
    .addStraight('sky_road', 26, 9.5, { guardRails: true, coins: 3 })
    .addCheckpoint(10)
    .addCurve('circular_track', 32, -150, 8.6, 14, { elevationDelta: 5, coins: 6 })
    .addMovingPlatform(22, 9.0, 'x', 7.5, 1.4, 0.5, 3)
    .addStraight('floating_platform', 24, 13, { guardRails: false, coins: 2 })
    .addCheckpoint(11)
    .addStraight('narrow_road', 36, 5.0, { guardRails: false, coins: 5 })
    .addStraight('boost_pad', 22, 8.8, { guardRails: true, coins: 3 })
    .addStraight('steep_ramp', 20, 8.8, { pitch: 0.32, guardRails: false, coins: 2 })
    .addJumpGap(30, -5, 7.8, 5)
    .addStraight('sky_road', 28, 12, { guardRails: true, coins: 3 });
  const finish = b.buildFinish(12);

  return {
    id: 10,
    name: 'Summit Crown',
    subtitle: 'The ultimate alpine stunt marathon above the clouds',
    difficulty: 'Expert',
    timeLimit: 130,
    parTimeGold: 58,
    parTimeSilver: 78,
    rewardCoins: 550,
    skyTopColor: '#194994',
    skyHorizonColor: '#DCEBF9',
    startPosition: [0, 62.1, -6],
    startRotationY: 0,
    fallY: 20,
    segments: b.segments,
    checkpoints: b.checkpoints,
    finish,
    coins: b.coins,
  };
}

export const LEVELS: LevelDef[] = [
  buildLevel1(),
  buildLevel2(),
  buildLevel3(),
  buildLevel4(),
  buildLevel5(),
  buildLevel6(),
  buildLevel7(),
  buildLevel8(),
  buildLevel9(),
  buildLevel10(),
];

export function getLevelDef(id: number): LevelDef {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}
