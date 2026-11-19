import * as THREE from 'three';
import { InputState, LevelDef, TrackSegmentDef } from './types';

export interface RuntimeSegment {
  def: TrackSegmentDef;
  mesh: THREE.Object3D;
  basePosition: THREE.Vector3;
  position: THREE.Vector3;
  deltaPosition: THREE.Vector3;
  quaternion: THREE.Quaternion;
  invQuaternion: THREE.Quaternion;
  upNormal: THREE.Vector3;
  forwardDir: THREE.Vector3;
  rightDir: THREE.Vector3;
  halfWidth: number;
  halfLength: number;
  halfThickness: number;
}

export interface VehiclePhysicsConfig {
  topSpeed: number;
  acceleration: number;
  handling: number;
  nitroPower: number;
  nitroCapacity: number;
  wheelRadius: number;
  chassisHeight: number;
  wheelBase: number;
  trackWidth: number;
  steeringSensitivity: number;
}

export interface PhysicsEvents {
  onCoinPickup: (coinIndex: number) => void;
  onCheckpoint: (checkpointId: number) => void;
  onFinish: () => void;
  onBoostPad: () => void;
  onJump: () => void;
  onLanding: (strength: number) => void;
  onFallRecover: () => void;
}

export interface VehiclePhysicsState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  quaternion: THREE.Quaternion;
  yaw: number;
  pitch: number;
  roll: number;
  steerAngle: number;
  wheelSpin: number;
  wheelCompressions: [number, number, number, number];
  grounded: boolean;
  wasGrounded: boolean;
  airborneTime: number;
  speedForward: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  boostPadTimer: number;
  // Loop state
  inLoop: RuntimeSegment | null;
  loopAngle: number;
  loopEntrySpeed: number;
  // Respawn state
  respawnPosition: THREE.Vector3;
  respawnYaw: number;
  highestCheckpoint: number;
  finished: boolean;
  coinsCollected: Set<number>;
}

// Reusable scratch vectors/quats to ensure zero per-frame garbage collection
const _localPos = new THREE.Vector3();
const _worldNormal = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _targetNormal = new THREE.Vector3(0, 1, 0);
const _wheelWorld = new THREE.Vector3();
const _velHoriz = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuat = new THREE.Quaternion();
const _loopQuat = new THREE.Quaternion();

export function createInitialPhysicsState(level: LevelDef): VehiclePhysicsState {
  const startPos = new THREE.Vector3(...level.startPosition);
  const quat = new THREE.Quaternion().setFromAxisAngle(_up, level.startRotationY);
  return {
    position: startPos.clone(),
    velocity: new THREE.Vector3(),
    quaternion: quat,
    yaw: level.startRotationY,
    pitch: 0,
    roll: 0,
    steerAngle: 0,
    wheelSpin: 0,
    wheelCompressions: [0, 0, 0, 0],
    grounded: true,
    wasGrounded: true,
    airborneTime: 0,
    speedForward: 0,
    nitro: 100,
    isBoosting: false,
    boostPadTimer: 0,
    inLoop: null,
    loopAngle: 0,
    loopEntrySpeed: 0,
    respawnPosition: startPos.clone(),
    respawnYaw: level.startRotationY,
    highestCheckpoint: -1,
    finished: false,
    coinsCollected: new Set<number>(),
  };
}

export function resetToCheckpoint(state: VehiclePhysicsState): void {
  state.position.copy(state.respawnPosition);
  state.position.y += 0.45;
  state.velocity.set(0, 0, 0);
  state.yaw = state.respawnYaw;
  state.pitch = 0;
  state.roll = 0;
  state.quaternion.setFromAxisAngle(_up, state.yaw);
  state.inLoop = null;
  state.loopAngle = 0;
  state.boostPadTimer = 0;
  state.airborneTime = 0;
  state.grounded = false;
  state.wasGrounded = false;
  state.wheelCompressions = [0, 0, 0, 0];
}

export function updateMovingSegments(segments: RuntimeSegment[], elapsed: number): void {
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.def.type !== 'moving_platform') {
      seg.deltaPosition.set(0, 0, 0);
      continue;
    }
    const prevX = seg.position.x;
    const prevY = seg.position.y;
    const prevZ = seg.position.z;

    const range = seg.def.moveRange ?? 6;
    const speed = seg.def.moveSpeed ?? 1.1;
    const phase = seg.def.movePhase ?? 0;
    const offset = Math.sin(elapsed * speed + phase) * range;

    seg.position.copy(seg.basePosition);
    if (seg.def.moveAxis === 'x') {
      seg.position.addScaledVector(seg.rightDir, offset);
    } else if (seg.def.moveAxis === 'y') {
      seg.position.y += offset;
    } else {
      seg.position.addScaledVector(seg.forwardDir, offset);
    }

    seg.deltaPosition.set(seg.position.x - prevX, seg.position.y - prevY, seg.position.z - prevZ);
    seg.mesh.position.copy(seg.position);
  }
}

interface SurfaceHit {
  segment: RuntimeSegment;
  surfaceY: number;
  normal: THREE.Vector3;
  distAbove: number;
}

function sampleSurfaceAt(
  worldX: number,
  worldY: number,
  worldZ: number,
  segments: RuntimeSegment[],
  outNormal: THREE.Vector3
): SurfaceHit | null {
  let bestSeg: RuntimeSegment | null = null;
  let bestY = -Infinity;
  let bestDist = Infinity;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.def.type === 'loop_track') continue;

    // Quick horizontal bounding radius reject
    const dx = worldX - seg.position.x;
    const dz = worldZ - seg.position.z;
    const maxR = seg.halfLength + seg.halfWidth + 2.5;
    if (dx * dx + dz * dz > maxR * maxR) continue;

    _localPos.set(dx, worldY - seg.position.y, dz).applyQuaternion(seg.invQuaternion);

    // Check within track deck width & length (small forgiving margin for tires)
    if (Math.abs(_localPos.x) <= seg.halfWidth + 0.55 && Math.abs(_localPos.z) <= seg.halfLength + 0.45) {
      const distAboveTop = _localPos.y - seg.halfThickness;
      // Accept surfaces from slightly above the wheels down to 3.4m below
      if (distAboveTop >= -1.65 && distAboveTop <= 2.2) {
        // Exact vertical projection onto the inclined top surface plane
        const topWorldY = worldY - distAboveTop / Math.max(0.25, seg.upNormal.y);
        const absDist = Math.abs(distAboveTop);
        if (absDist < bestDist || (Math.abs(absDist - bestDist) < 0.15 && topWorldY > bestY)) {
          bestDist = absDist;
          bestY = topWorldY;
          bestSeg = seg;
        }
      }
    }
  }

  if (!bestSeg) return null;
  outNormal.copy(bestSeg.upNormal);
  return {
    segment: bestSeg,
    surfaceY: bestY,
    normal: outNormal,
    distAbove: worldY - bestY,
  };
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  input: InputState,
  config: VehiclePhysicsConfig,
  level: LevelDef,
  segments: RuntimeSegment[],
  dt: number,
  events: PhysicsEvents
): void {
  if (state.finished) {
    // Gentle coasting stop after crossing finish line
    state.velocity.multiplyScalar(Math.max(0, 1 - dt * 3.5));
    state.position.addScaledVector(state.velocity, dt);
    state.speedForward = state.velocity.length();
    state.isBoosting = false;
    return;
  }

  // Handle active 360-degree vertical stunt loop traversal
  if (state.inLoop) {
    stepLoopTraversal(state, input, config, dt, level, events);
    return;
  }

  // Check if entering any loop segment
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.def.type !== 'loop_track') continue;
    const dx = state.position.x - seg.position.x;
    const dy = state.position.y - seg.position.y;
    const dz = state.position.z - seg.position.z;
    if (Math.abs(dy) < 2.6 && dx * dx + dz * dz < 16) {
      const fwdDot = state.velocity.dot(seg.forwardDir);
      if (fwdDot > 12) {
        state.inLoop = seg;
        state.loopAngle = 0.02;
        state.loopEntrySpeed = Math.max(29, Math.min(48, fwdDot * 1.15));
        state.grounded = true;
        events.onBoostPad();
        return;
      }
    }
  }

  // Forward & right vectors from current yaw
  _fwd.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  _right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

  // Sample ground right under vehicle center + 4 corners for suspension feel
  const centerHit = sampleSurfaceAt(
    state.position.x,
    state.position.y,
    state.position.z,
    segments,
    _worldNormal
  );

  // Determine grounded state using normal-relative velocity so high-speed ramps stay smooth
  let onGround = false;
  let activeSeg: RuntimeSegment | null = null;
  const normalVel = centerHit ? state.velocity.dot(centerHit.normal) : 0;
  if (centerHit && centerHit.distAbove <= 0.65 && normalVel <= 4.5) {
    onGround = true;
    activeSeg = centerHit.segment;
    _targetNormal.copy(centerHit.normal);

    // Carry vehicle smoothly with moving platforms
    if (activeSeg.def.type === 'moving_platform') {
      state.position.add(activeSeg.deltaPosition);
    }

    // Snap Y smoothly onto top of surface
    const penetration = centerHit.surfaceY - state.position.y;
    if (penetration > -0.35) {
      state.position.y = THREE.MathUtils.lerp(state.position.y, centerHit.surfaceY, Math.min(1, dt * 26));
    }

    // Trigger landing sound if returning from significant air time
    if (!state.wasGrounded && state.airborneTime > 0.28) {
      const impactStrength = Math.min(1, Math.abs(state.velocity.y) / 18);
      events.onLanding(impactStrength);
    }

    // Align velocity along ramp/track slope (preserving launch energy on ramps!)
    const vn = state.velocity.dot(_targetNormal);
    if (vn < 0) {
      state.velocity.addScaledVector(_targetNormal, -vn);
    }

    // Boost pad trigger
    if (activeSeg.def.type === 'boost_pad') {
      if (state.boostPadTimer <= 0.1) {
        events.onBoostPad();
      }
      state.boostPadTimer = 0.85;
      state.nitro = Math.min(100, state.nitro + dt * 35);
    }

    // Guardrail soft containment on tracks that have guardRails
    if (activeSeg.def.guardRails) {
      _localPos
        .set(
          state.position.x - activeSeg.position.x,
          state.position.y - activeSeg.position.y,
          state.position.z - activeSeg.position.z
        )
        .applyQuaternion(activeSeg.invQuaternion);

      const railLimit = activeSeg.halfWidth - 1.15;
      if (Math.abs(_localPos.x) > railLimit) {
        const sign = Math.sign(_localPos.x);
        _localPos.x = sign * railLimit;
        _localPos.applyQuaternion(activeSeg.quaternion).add(activeSeg.position);
        state.position.x = _localPos.x;
        state.position.z = _localPos.z;
        // Dampen outward lateral speed
        const latSpeed = state.velocity.dot(activeSeg.rightDir);
        if (latSpeed * sign > 0) {
          state.velocity.addScaledVector(activeSeg.rightDir, -latSpeed * 0.8);
        }
      }
    }
  }

  // Trigger jump launch SFX when leaving a steep ramp into midair
  if (state.wasGrounded && !onGround && state.velocity.y > 3.2) {
    events.onJump();
  }

  state.wasGrounded = state.grounded;
  state.grounded = onGround;

  if (onGround) {
    state.airborneTime = 0;
  } else {
    state.airborneTime += dt;
  }

  if (state.boostPadTimer > 0) {
    state.boostPadTimer = Math.max(0, state.boostPadTimer - dt);
  }

  // Steering input smoothing
  const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const targetSteer = steerInput * 0.48 * config.steeringSensitivity;
  state.steerAngle = THREE.MathUtils.damp(state.steerAngle, targetSteer, 11, dt);

  // Nitro management
  const wantsNitro = input.nitro && state.nitro > 2 && (input.gas || state.speedForward > 4);
  state.isBoosting = wantsNitro || state.boostPadTimer > 0;
  if (wantsNitro) {
    const drainRate = 100 / config.nitroCapacity;
    state.nitro = Math.max(0, state.nitro - drainRate * dt);
  } else {
    // Smooth recharge while driving
    state.nitro = Math.min(100, state.nitro + (onGround ? 12 : 16) * dt);
  }

  // Compute current forward & lateral velocity components
  const currentFwdSpeed = state.velocity.dot(_fwd);
  const currentLatSpeed = state.velocity.dot(_right);

  if (onGround) {
    const effectiveTopSpeed =
      config.topSpeed + (state.isBoosting ? config.nitroPower * 0.82 : 0) + (state.boostPadTimer > 0 ? 12 : 0);

    let accel = 0;
    if (input.gas) {
      accel += config.acceleration;
    }
    if (input.brake) {
      if (currentFwdSpeed > 1.5) {
        accel -= config.acceleration * 1.9;
      } else {
        accel -= config.acceleration * 0.65; // Smooth reverse
      }
    }
    if (wantsNitro) {
      accel += config.nitroPower * 1.25;
    }
    if (state.boostPadTimer > 0) {
      accel += 36;
    }

    // Apply rolling drag when coasting
    let nextFwdSpeed = currentFwdSpeed + accel * dt;
    if (!input.gas && !input.brake && !state.isBoosting) {
      nextFwdSpeed *= Math.max(0, 1 - dt * 1.45);
    }
    nextFwdSpeed = THREE.MathUtils.clamp(nextFwdSpeed, -14, effectiveTopSpeed);

    // Steering yaw rate scales with speed so stationary wheels don't spin the car
    const speedFactor = THREE.MathUtils.clamp(Math.abs(nextFwdSpeed) / 7.5, 0, 1);
    const highSpeedDamp = THREE.MathUtils.lerp(1.0, 0.64, THREE.MathUtils.clamp(Math.abs(nextFwdSpeed) / 48, 0, 1));
    const dirSign = nextFwdSpeed >= -0.2 ? 1 : -1;
    state.yaw += steerInput * config.handling * config.steeringSensitivity * speedFactor * highSpeedDamp * dirSign * dt;

    // Recompute forward/right with updated yaw and project onto track plane
    _fwd.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    _right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

    // Project forward direction onto track slope normal so ramps propel cleanly upward!
    const slopeFwd = _velHoriz.copy(_fwd).addScaledVector(_targetNormal, -_fwd.dot(_targetNormal)).normalize();

    // Lateral grip (higher wheels upgrade = crisper grip with fun off-road drift)
    const dampedLat = currentLatSpeed * Math.max(0, 1 - dt * (7.2 + config.handling * 1.4));

    state.velocity.copy(slopeFwd).multiplyScalar(nextFwdSpeed).addScaledVector(_right, dampedLat);

    // Smoothly align visual pitch & roll to track normal
    const targetPitch = Math.asin(THREE.MathUtils.clamp(slopeFwd.y, -0.65, 0.65));
    const rightOnSlope = _right.dot(_targetNormal);
    const turnBodyRoll = -steerInput * speedFactor * 0.085;
    const targetRoll = Math.asin(THREE.MathUtils.clamp(-rightOnSlope, -0.45, 0.45)) + turnBodyRoll;

    state.pitch = THREE.MathUtils.damp(state.pitch, targetPitch, 12, dt);
    state.roll = THREE.MathUtils.damp(state.roll, targetRoll, 10, dt);
  } else {
    // Airborne physics: strong arcade gravity + subtle air steering/leveling
    state.velocity.y -= 26.5 * dt;
    if (wantsNitro) {
      state.velocity.addScaledVector(_fwd, config.nitroPower * 0.55 * dt);
    }
    // Slight mid-air yaw control for landing precision
    state.yaw += steerInput * 0.72 * dt;
    // Gently level nose slightly toward velocity trajectory while airborne
    const airPitch = THREE.MathUtils.clamp(state.velocity.y * 0.025, -0.35, 0.35);
    state.pitch = THREE.MathUtils.damp(state.pitch, airPitch, 3.5, dt);
    state.roll = THREE.MathUtils.damp(state.roll, -steerInput * 0.14, 4.0, dt);
  }

  // Integrate world position
  state.position.addScaledVector(state.velocity, dt);
  state.speedForward = state.velocity.dot(_fwd);

  // Update visual orientation quaternion
  _euler.set(state.pitch, state.yaw, state.roll, 'YXZ');
  state.quaternion.setFromEuler(_euler);

  // Spin wheels proportional to forward speed
  const wheelCircumSpeed = onGround ? state.speedForward : state.speedForward * 0.5 + (input.gas ? 14 : 0);
  state.wheelSpin -= (wheelCircumSpeed / Math.max(0.4, config.wheelRadius)) * dt;

  // Individual 4-wheel suspension compression animation
  const halfT = config.trackWidth * 0.5;
  const halfB = config.wheelBase * 0.5;
  const corners: Array<[number, number]> = [
    [-halfT, -halfB],
    [halfT, -halfB],
    [-halfT, halfB],
    [halfT, halfB],
  ];
  for (let w = 0; w < 4; w++) {
    let targetComp = -0.18; // Extended droop when airborne
    if (onGround) {
      _wheelWorld.set(corners[w][0], 0.25, corners[w][1]).applyQuaternion(state.quaternion).add(state.position);
      const hit = sampleSurfaceAt(_wheelWorld.x, _wheelWorld.y, _wheelWorld.z, segments, _worldNormal);
      if (hit) {
        const diff = hit.surfaceY - (_wheelWorld.y - 0.25);
        targetComp = THREE.MathUtils.clamp(diff * 0.6, -0.16, 0.24);
      } else {
        targetComp = -0.14;
      }
      // Pitch squat on acceleration / dive on braking
      if (input.gas && w >= 2) targetComp += 0.07;
      if (input.brake && w < 2) targetComp += 0.08;
    }
    state.wheelCompressions[w] = THREE.MathUtils.damp(state.wheelCompressions[w], targetComp, 16, dt);
  }

  // Check coin pickups, checkpoints, finish line & fall recovery
  checkTriggersAndFall(state, level, events);
}

function stepLoopTraversal(
  state: VehiclePhysicsState,
  input: InputState,
  config: VehiclePhysicsConfig,
  dt: number,
  level: LevelDef,
  events: PhysicsEvents
): void {
  const seg = state.inLoop!;
  const radius = seg.def.loopRadius ?? 12;
  const latTotal = seg.def.loopLateralOffset ?? 7.2;

  const speed = Math.max(26, state.loopEntrySpeed + (input.gas || input.nitro ? 5 : 0));
  const angularVel = speed / radius;
  state.loopAngle += angularVel * dt;

  const theta = state.loopAngle;
  const progress = Math.min(1, theta / (Math.PI * 2));

  // Parametric 360-degree vertical loop position
  const fDist = Math.sin(theta) * radius;
  const uDist = (1 - Math.cos(theta)) * radius;
  const rDist = progress * latTotal;

  state.position
    .copy(seg.position)
    .addScaledVector(seg.forwardDir, fDist)
    .addScaledVector(_up, uDist)
    .addScaledVector(seg.rightDir, rDist);

  // Align truck pitch seamlessly through the full 360 loop
  _tmpQuat.setFromAxisAngle(_up, seg.def.rotationY);
  _loopQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), theta);
  state.quaternion.copy(_tmpQuat).multiply(_loopQuat);

  state.speedForward = speed;
  state.wheelSpin -= (speed / Math.max(0.4, config.wheelRadius)) * dt;
  state.wheelCompressions = [0.14, 0.14, 0.14, 0.14];
  state.grounded = true;
  state.isBoosting = true;

  // Check coins inside loop!
  checkTriggersAndFall(state, level, events);

  if (state.loopAngle >= Math.PI * 2) {
    state.inLoop = null;
    state.loopAngle = 0;
    state.yaw = seg.def.rotationY;
    state.pitch = 0;
    state.roll = 0;
    state.quaternion.setFromAxisAngle(_up, state.yaw);
    state.velocity.copy(seg.forwardDir).multiplyScalar(speed * 0.95);
  }
}

function checkTriggersAndFall(
  state: VehiclePhysicsState,
  level: LevelDef,
  events: PhysicsEvents
): void {
  // 1. Coin collisions
  for (let i = 0; i < level.coins.length; i++) {
    if (state.coinsCollected.has(i)) continue;
    const c = level.coins[i].position;
    const dx = state.position.x - c[0];
    const dy = state.position.y + 1.0 - c[1];
    const dz = state.position.z - c[2];
    if (dx * dx + dy * dy + dz * dz < 7.2) {
      state.coinsCollected.add(i);
      events.onCoinPickup(i);
    }
  }

  // 2. Checkpoints
  for (let i = 0; i < level.checkpoints.length; i++) {
    const cp = level.checkpoints[i];
    if (cp.id <= state.highestCheckpoint) continue;
    const dx = state.position.x - cp.position[0];
    const dy = state.position.y - cp.position[1];
    const dz = state.position.z - cp.position[2];
    const halfW = cp.width * 0.65;
    if (Math.abs(dy) < 5.5 && dx * dx + dz * dz < halfW * halfW) {
      state.highestCheckpoint = cp.id;
      state.respawnPosition.set(cp.position[0], cp.position[1] + 0.3, cp.position[2]);
      state.respawnYaw = cp.rotationY;
      events.onCheckpoint(cp.id);
    }
  }

  // 3. Finish Line trigger
  const fin = level.finish;
  const fdx = state.position.x - fin.position[0];
  const fdy = state.position.y - fin.position[1];
  const fdz = state.position.z - fin.position[2];
  const finR = fin.width * 0.65;
  if (!state.finished && Math.abs(fdy) < 6 && fdx * fdx + fdz * fdz < finR * finR) {
    state.finished = true;
    events.onFinish();
    return;
  }

  // 4. Fall recovery when dropping off elevated tracks
  if (state.position.y < level.fallY) {
    resetToCheckpoint(state);
    events.onFallRecover();
  }
}
