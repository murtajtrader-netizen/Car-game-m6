import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { AnimatedEnvironment, buildMountainEnvironment } from './environment';
import { getLevelDef } from './levels';
import {
  createInitialPhysicsState,
  resetToCheckpoint,
  RuntimeSegment,
  stepVehiclePhysics,
  updateMovingSegments,
  VehiclePhysicsConfig,
  VehiclePhysicsState,
} from './physics';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  CameraMode,
  GameSettings,
  HudSnapshot,
  InputState,
  LevelDef,
  LevelResult,
  TrackSegmentDef,
  VehicleId,
  VehicleUpgradeLevels,
} from './types';
import {
  buildVehicleRig,
  getEffectiveVehicleStats,
  getVehicleSpec,
  VehicleRig,
} from './vehicles';

interface Particle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  active: boolean;
}

interface CheckpointVisual {
  id: number;
  bannerMat: THREE.MeshStandardMaterial;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelComplete: (result: LevelResult) => void;
  onLevelFailed: (result: LevelResult) => void;
  onReady: () => void;
}

// Reusable scratch objects (zero GC inside animation loop)
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _curLookAt = new THREE.Vector3();
const _vehicleFwd = new THREE.Vector3();
const _vehicleUp = new THREE.Vector3();
const _vehicleRight = new THREE.Vector3();
const _eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');
const _particleOrigin = new THREE.Vector3();
const _focusPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private textures: ProceduralTextureSet;
  private environment: AnimatedEnvironment;
  private sound: SoundEngine;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private trackGroup = new THREE.Group();
  private runtimeSegments: RuntimeSegment[] = [];
  private coinMeshes: THREE.Mesh[] = [];
  private checkpointVisuals: CheckpointVisual[] = [];
  private trackDisposables: Array<THREE.BufferGeometry | THREE.Material> = [];

  private vehicleRig: VehicleRig | null = null;
  private currentVehicleId: VehicleId = 'monster_truck';
  private currentPaintHex = '#D92D20';
  private currentUpgrades: VehicleUpgradeLevels = { wheels: 1, engine: 1, speed: 1, nitro: 1 };

  private currentLevel: LevelDef = getLevelDef(1);
  private physicsState: VehiclePhysicsState = createInitialPhysicsState(this.currentLevel);
  private settings: GameSettings;

  private mode: 'showroom' | 'playing' | 'paused' = 'showroom';
  private cameraMode: CameraMode = 'chase';
  private orbitYawOffset = 0;
  private showroomAngle = 0.55;
  private isDraggingOrbit = false;
  private lastPointerX = 0;

  private input: InputState = { left: false, right: false, gas: false, brake: false, nitro: false };
  private particles: Particle[] = [];
  private particleCursor = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTotal = 0;
  private levelTimeElapsed = 0;
  private hudEmitAccum = 0;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private startToFinishDist = 200;

  private resizeObserver: ResizeObserver | null = null;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    sound: SoundEngine,
    settings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.sound = sound;
    this.settings = { ...settings };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    // 1. Renderer setup with Software WebGL guard & ACES filmic color pipeline
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsQuality === 'high',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, settings.graphicsQuality === 'high' ? 2 : 1.25)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphicsQuality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon Fog & Mandatory RoomEnvironment reflections
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#BFE3FA');
    this.scene.fog = new THREE.FogExp2('#C9E7FA', 0.0021);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Camera
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 1100);
    this.camera.position.set(6, 36, 4);

    // 4. Balanced 3-Point Outdoor Daylight Rig (<= 3 lights, 1 shadow caster)
    const hemi = new THREE.HemisphereLight(0x9bd3ff, 0x4c6b3c, 0.92);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.9);
    this.sunLight.position.set(60, 110, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x88ccff, 0.45);
    rimLight.position.set(-70, 45, -80);
    this.scene.add(rimLight);

    // 5. Procedural Textures & Mountain World
    this.textures = createProceduralTextures(this.renderer);
    this.environment = buildMountainEnvironment();
    this.environment.setWeatherMode(settings.weatherMode);
    this.scene.add(this.environment.group);
    this.scene.add(this.trackGroup);

    // 6. Particle Pool (pre-allocated)
    this.initParticles();

    // 7. Load initial level + vehicle in showroom mode
    this.loadLevel(1);
    this.setVehicle('monster_truck', '#D92D20', { wheels: 1, engine: 1, speed: 1, nitro: 1 });
    this.setMode('showroom');

    // Pre-warm shaders once on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 8. Canvas pointer orbit drag & resize handling
    this.setupPointerOrbit();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
    };
    this.onContextRestoredBound = () => {
      this.handleResize();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.lastTimestamp = performance.now();
    this.callbacks.onReady();
    this.scheduleNextFrame();
  }

  private initParticles(): void {
    const geo = new THREE.DodecahedronGeometry(0.32, 0);
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        baseScale: 1,
        active: false,
      });
    }
  }

  private spawnParticle(
    origin: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    scale: number,
    life: number
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.life = life;
    p.maxLife = life;
    p.baseScale = scale;
    p.vel.set(vx, vy, vz);
    p.mat.color.setHex(colorHex);
    p.mat.opacity = 0.9;
    p.mesh.position.copy(origin);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const ratio = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y += 1.5 * dt;
      p.mesh.scale.setScalar(p.baseScale * (0.4 + ratio * 0.9));
      p.mat.opacity = ratio * 0.85;
    }
  }

  private setupPointerOrbit(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      if (this.mode === 'showroom' || (this.mode === 'playing' && this.cameraMode === 'orbit')) {
        this.isDraggingOrbit = true;
        this.lastPointerX = e.clientX;
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isDraggingOrbit) return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      if (this.mode === 'showroom') {
        this.showroomAngle -= dx * 0.008;
      } else if (this.cameraMode === 'orbit') {
        this.orbitYawOffset -= dx * 0.008;
      }
    });
    window.addEventListener('pointerup', () => {
      this.isDraggingOrbit = false;
    });
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.environment.setWeatherMode(settings.weatherMode);
    if (!this.isSoftwareGl) {
      const high = settings.graphicsQuality === 'high';
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1.25));
      this.renderer.shadowMap.enabled = high;
      this.sunLight.castShadow = high;
    }
  }

  public setInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public clearInputs(): void {
    this.input.left = false;
    this.input.right = false;
    this.input.gas = false;
    this.input.brake = false;
    this.input.nitro = false;
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'far', 'high', 'hood', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    if (this.cameraMode !== 'orbit') {
      this.orbitYawOffset = 0;
    }
    this.showBanner(`Camera: ${this.cameraMode.toUpperCase()}`, 1.4);
    this.emitHud();
    return this.cameraMode;
  }

  public setMode(mode: 'showroom' | 'playing' | 'paused'): void {
    this.mode = mode;
    this.sound.setDrivingActive(mode === 'playing');
    if (mode !== 'playing') {
      this.clearInputs();
    }
    if (mode === 'showroom') {
      // Snap truck cleanly to start platform for dramatic mountain showcase
      resetToCheckpoint(this.physicsState);
      this.physicsState.position.set(...this.currentLevel.startPosition);
      this.physicsState.yaw = this.currentLevel.startRotationY;
      this.physicsState.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.physicsState.yaw);
      this.syncVehicleMesh();
    }
  }

  public setVehicle(
    vehicleId: VehicleId,
    paintHex: string,
    upgrades: VehicleUpgradeLevels
  ): void {
    this.currentVehicleId = vehicleId;
    this.currentPaintHex = paintHex;
    this.currentUpgrades = { ...upgrades };

    if (this.vehicleRig) {
      this.scene.remove(this.vehicleRig.root);
      this.vehicleRig.dispose();
    }

    const spec = getVehicleSpec(vehicleId);
    this.vehicleRig = buildVehicleRig(
      spec,
      paintHex,
      upgrades,
      this.textures.tireTread,
      this.textures.contactShadow
    );
    this.scene.add(this.vehicleRig.root);
    this.syncVehicleMesh();
  }

  public updateVehiclePaint(paintHex: string): void {
    this.currentPaintHex = paintHex;
    if (!this.vehicleRig) return;
    this.vehicleRig.paintMaterials.forEach((m) => m.color.set(paintHex));
  }

  public loadLevel(levelId: number): void {
    this.clearTrackGroup();
    this.currentLevel = getLevelDef(levelId);
    this.physicsState = createInitialPhysicsState(this.currentLevel);
    this.levelTimeElapsed = 0;
    this.statusBanner = null;
    this.statusBannerTimer = 0;

    // Sync sky colors & atmospheric fog to level
    this.environment.setSkyColors(
      this.currentLevel.skyTopColor,
      this.currentLevel.skyHorizonColor
    );
    this.scene.fog = new THREE.FogExp2(this.currentLevel.skyHorizonColor, 0.0019);

    const startV = new THREE.Vector3(...this.currentLevel.startPosition);
    const finV = new THREE.Vector3(...this.currentLevel.finish.position);
    this.startToFinishDist = Math.max(50, startV.distanceTo(finV));

    this.buildTrackMeshes(this.currentLevel);
    this.syncVehicleMesh();

    // Immediately position camera behind vehicle so there is no wild camera whip on load
    const yaw = this.physicsState.yaw;
    this.camera.position.set(
      this.physicsState.position.x + Math.sin(yaw) * 11,
      this.physicsState.position.y + 5.2,
      this.physicsState.position.z + Math.cos(yaw) * 11
    );
    _curLookAt.copy(this.physicsState.position).add(new THREE.Vector3(0, 1.5, 0));
    this.camera.lookAt(_curLookAt);
    this.emitHud();
  }

  public restartLevel(): void {
    this.loadLevel(this.currentLevel.id);
    this.setMode('playing');
    this.showBanner(`Level ${this.currentLevel.id}: ${this.currentLevel.name}`, 2.2);
  }

  public recoverToCheckpoint(): void {
    resetToCheckpoint(this.physicsState);
    this.showBanner('Recovered at Checkpoint', 1.6);
    this.sound.playImpact(0.45);
  }

  private showBanner(text: string, duration = 1.8): void {
    this.statusBanner = text;
    this.statusBannerTimer = duration;
  }

  private clearTrackGroup(): void {
    while (this.trackGroup.children.length > 0) {
      this.trackGroup.remove(this.trackGroup.children[0]);
    }
    this.trackDisposables.forEach((d) => d.dispose());
    this.trackDisposables = [];
    this.runtimeSegments = [];
    this.coinMeshes = [];
    this.checkpointVisuals = [];
  }

  private buildTrackMeshes(level: LevelDef): void {
    const trackDisp = <T extends THREE.BufferGeometry | THREE.Material>(item: T): T => {
      this.trackDisposables.push(item);
      return item;
    };

    // Shared track PBR materials
    const woodMat = trackDisp(
      new THREE.MeshStandardMaterial({
        map: this.textures.woodPlanks,
        roughness: 0.82,
        metalness: 0.04,
      })
    );
    const beamMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0x5c361a,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    const skyRoadMat = trackDisp(
      new THREE.MeshStandardMaterial({
        map: this.textures.skyRoad,
        roughness: 0.62,
        metalness: 0.14,
      })
    );
    const narrowMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0xb45309,
        map: this.textures.woodPlanks,
        roughness: 0.72,
        metalness: 0.12,
      })
    );
    const rampMat = trackDisp(
      new THREE.MeshStandardMaterial({
        map: this.textures.rampArrow,
        roughness: 0.65,
        metalness: 0.1,
      })
    );
    const boostMat = trackDisp(
      new THREE.MeshStandardMaterial({
        map: this.textures.boostPad,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.65,
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    const movingMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        map: this.textures.skyRoad,
        roughness: 0.5,
        metalness: 0.25,
      })
    );
    const grassMat = trackDisp(
      new THREE.MeshStandardMaterial({
        map: this.textures.grassTop,
        roughness: 0.9,
        metalness: 0.0,
      })
    );
    const rockMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0x6f6256,
        roughness: 0.92,
        flatShading: true,
      })
    );
    const railMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.55,
        metalness: 0.25,
      })
    );
    const metalPostMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.45,
        metalness: 0.6,
      })
    );

    const buildSegmentVisual = (def: TrackSegmentDef): THREE.Object3D => {
      if (def.type === 'loop_track') {
        return this.buildLoopMesh(def, skyRoadMat, railMat, boostMat, trackDisp);
      }

      const segGroup = new THREE.Group();
      const thickness = def.thickness ?? 0.7;

      if (def.type === 'floating_platform') {
        // Floating grassy alpine island deck + tapered rocky cliff underneath
        const topDeck = new THREE.Mesh(
          trackDisp(new THREE.BoxGeometry(def.width, 0.8, def.length)),
          grassMat
        );
        topDeck.position.y = thickness * 0.5 - 0.4;
        topDeck.receiveShadow = true;
        segGroup.add(topDeck);

        // Center timber road pad on island
        const roadStrip = new THREE.Mesh(
          trackDisp(new THREE.BoxGeometry(Math.min(def.width * 0.68, 9.6), 0.14, def.length - 0.5)),
          woodMat
        );
        roadStrip.position.y = thickness * 0.5 + 0.02;
        roadStrip.receiveShadow = true;
        segGroup.add(roadStrip);

        const cliffRadius = Math.max(def.width, def.length) * 0.58;
        const cliffGeo = trackDisp(new THREE.ConeGeometry(cliffRadius, 12, 7));
        cliffGeo.rotateX(Math.PI);
        const cliff = new THREE.Mesh(cliffGeo, rockMat);
        cliff.position.y = thickness * 0.5 - 6.6;
        segGroup.add(cliff);
      } else {
        const deckMat =
          def.type === 'boost_pad'
            ? boostMat
            : def.type === 'steep_ramp'
              ? rampMat
              : def.type === 'sky_road'
                ? skyRoadMat
                : def.type === 'moving_platform'
                  ? movingMat
                  : def.type === 'narrow_road'
                    ? narrowMat
                    : woodMat;

        const deck = new THREE.Mesh(
          trackDisp(new THREE.BoxGeometry(def.width, thickness, def.length)),
          deckMat
        );
        deck.receiveShadow = true;
        deck.castShadow = true;
        segGroup.add(deck);

        // Underside wooden / steel structural cross-girders + descending trestle piers on wooden bridges
        const girderCount = Math.max(2, Math.floor(def.length / 8));
        const girderGeo = trackDisp(new THREE.BoxGeometry(def.width * 0.94, 0.45, 0.55));
        for (let g = 0; g < girderCount; g++) {
          const zOff = ((g + 0.5) / girderCount - 0.5) * def.length;
          const girder = new THREE.Mesh(girderGeo, beamMat);
          girder.position.set(0, -thickness * 0.5 - 0.22, zOff);
          segGroup.add(girder);
        }

        if (def.type === 'wooden_bridge' && def.length >= 22) {
          const pierGeo = trackDisp(new THREE.BoxGeometry(0.65, 18, 0.65));
          const crossBraceGeo = trackDisp(new THREE.BoxGeometry(def.width * 0.85, 0.45, 0.45));
          for (const sx of [-1, 1]) {
            const pier = new THREE.Mesh(pierGeo, beamMat);
            pier.position.set(sx * (def.width * 0.44), -thickness * 0.5 - 9.0, 0);
            segGroup.add(pier);
          }
          const lowerBrace = new THREE.Mesh(crossBraceGeo, beamMat);
          lowerBrace.position.set(0, -thickness * 0.5 - 5.5, 0);
          segGroup.add(lowerBrace);

          // Tall wooden suspension portal frame rising cleanly above bridge edges
          const towerGeo = trackDisp(new THREE.BoxGeometry(0.45, 5.4, 0.45));
          for (const sx of [-1, 1]) {
            const tower = new THREE.Mesh(towerGeo, beamMat);
            tower.position.set(sx * (def.width * 0.5 - 0.16), thickness * 0.5 + 2.7, 0);
            tower.castShadow = true;
            segGroup.add(tower);
          }
          const topBeam = new THREE.Mesh(
            trackDisp(new THREE.BoxGeometry(def.width + 0.2, 0.42, 0.52)),
            beamMat
          );
          topBeam.position.set(0, thickness * 0.5 + 5.35, 0);
          segGroup.add(topBeam);
        }

        // Moving platform glowing edge beacons
        if (def.type === 'moving_platform') {
          const beaconMat = trackDisp(
            new THREE.MeshStandardMaterial({
              color: 0xfef08a,
              emissive: 0xf59e0b,
              emissiveIntensity: 1.4,
            })
          );
          const beaconGeo = trackDisp(new THREE.BoxGeometry(0.45, 0.55, 0.45));
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              const beacon = new THREE.Mesh(beaconGeo, beaconMat);
              beacon.position.set(sx * (def.width * 0.5 - 0.35), thickness * 0.5 + 0.28, sz * (def.length * 0.5 - 0.5));
              segGroup.add(beacon);
            }
          }
        }
      }

      // Guardrails & wooden/steel posts along bridges & sky roads
      if (def.guardRails) {
        const railH = 0.85;
        const railGeo = trackDisp(new THREE.BoxGeometry(0.22, 0.22, def.length));
        const postGeo = trackDisp(new THREE.BoxGeometry(0.26, railH, 0.26));
        const postCount = Math.max(2, Math.floor(def.length / 6.5));
        const usedRailMat = def.type === 'sky_road' || def.type === 'boost_pad' ? railMat : beamMat;

        for (const sx of [-1, 1]) {
          const rx = sx * (def.width * 0.5 - 0.18);
          const topRail = new THREE.Mesh(railGeo, usedRailMat);
          topRail.position.set(rx, thickness * 0.5 + railH * 0.82, 0);
          topRail.castShadow = true;
          segGroup.add(topRail);

          const midRail = new THREE.Mesh(railGeo, usedRailMat);
          midRail.position.set(rx, thickness * 0.5 + railH * 0.42, 0);
          segGroup.add(midRail);

          for (let p = 0; p < postCount; p++) {
            const pz = ((p + 0.5) / postCount - 0.5) * def.length;
            const post = new THREE.Mesh(postGeo, metalPostMat);
            post.position.set(rx, thickness * 0.5 + railH * 0.5, pz);
            segGroup.add(post);
          }
        }
      }

      return segGroup;
    };

    // Instantiate all track segments & physics descriptors
    for (const def of level.segments) {
      const mesh = buildSegmentVisual(def);
      const quat = new THREE.Quaternion();
      _eulerTmp.set(def.pitch ?? 0, def.rotationY, def.roll ?? 0, 'YXZ');
      quat.setFromEuler(_eulerTmp);

      mesh.position.set(...def.position);
      mesh.quaternion.copy(quat);
      this.trackGroup.add(mesh);

      const invQuat = quat.clone().invert();
      const upNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(quat).normalize();
      const forwardDir = new THREE.Vector3(0, 0, -1).applyQuaternion(quat).normalize();
      const rightDir = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();

      this.runtimeSegments.push({
        def,
        mesh,
        basePosition: new THREE.Vector3(...def.position),
        position: new THREE.Vector3(...def.position),
        deltaPosition: new THREE.Vector3(),
        quaternion: quat,
        invQuaternion: invQuat,
        upNormal,
        forwardDir,
        rightDir,
        halfWidth: def.width * 0.5,
        halfLength: def.length * 0.5,
        halfThickness: (def.thickness ?? 0.7) * 0.5,
      });
    }

    // Build Checkpoints
    const pillarGeo = trackDisp(new THREE.CylinderGeometry(0.32, 0.4, 6.2, 10));
    const pillarMat = trackDisp(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.4 })
    );
    for (const cp of level.checkpoints) {
      const cpGroup = new THREE.Group();
      cpGroup.position.set(...cp.position);
      cpGroup.rotation.y = cp.rotationY;

      const bannerMat = trackDisp(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.75,
          roughness: 0.35,
        })
      );

      for (const sx of [-1, 1]) {
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(sx * (cp.width * 0.5), 3.1, 0);
        pillar.castShadow = true;
        cpGroup.add(pillar);
      }

      const arch = new THREE.Mesh(
        trackDisp(new THREE.BoxGeometry(cp.width + 0.9, 1.0, 0.55)),
        bannerMat
      );
      arch.position.set(0, 6.0, 0);
      cpGroup.add(arch);

      this.trackGroup.add(cpGroup);
      this.checkpointVisuals.push({ id: cp.id, bannerMat });
    }

    // Build Grand Checkered Finish Arch
    const fin = level.finish;
    const finGroup = new THREE.Group();
    finGroup.position.set(...fin.position);
    finGroup.rotation.y = fin.rotationY;

    const finPillarMat = trackDisp(
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.38, metalness: 0.35 })
    );
    const finBannerMat = trackDisp(
      new THREE.MeshStandardMaterial({
        map: this.textures.finishChecker,
        emissive: 0xffffff,
        emissiveIntensity: 0.22,
        roughness: 0.4,
      })
    );
    const finPillarGeo = trackDisp(new THREE.CylinderGeometry(0.45, 0.58, 8.2, 12));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(finPillarGeo, finPillarMat);
      p.position.set(sx * (fin.width * 0.5), 4.1, 0);
      p.castShadow = true;
      finGroup.add(p);
    }
    const finBanner = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(fin.width + 1.4, 1.85, 0.75)),
      finBannerMat
    );
    finBanner.position.set(0, 7.6, 0);
    finGroup.add(finBanner);

    // Checkered road threshold line
    const finStrip = new THREE.Mesh(
      trackDisp(new THREE.PlaneGeometry(fin.width, 2.6)),
      finBannerMat
    );
    finStrip.rotation.x = -Math.PI / 2;
    finStrip.position.y = 0.08;
    finGroup.add(finStrip);
    this.trackGroup.add(finGroup);

    // Build Spinning 3D Collectible Gold Coins
    const coinGeo = trackDisp(new THREE.CylinderGeometry(0.75, 0.75, 0.18, 18));
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.4,
        metalness: 0.88,
        roughness: 0.18,
      })
    );

    for (const c of level.coins) {
      const coinMesh = new THREE.Mesh(coinGeo, coinMat);
      coinMesh.position.set(...c.position);
      coinMesh.castShadow = true;
      this.trackGroup.add(coinMesh);
      this.coinMeshes.push(coinMesh);
    }
  }

  private buildLoopMesh(
    def: TrackSegmentDef,
    roadMat: THREE.Material,
    railMat: THREE.Material,
    accentMat: THREE.Material,
    trackDisp: <T extends THREE.BufferGeometry | THREE.Material>(item: T) => T
  ): THREE.Group {
    const group = new THREE.Group();
    const radius = def.loopRadius ?? 12;
    const latOffset = def.loopLateralOffset ?? 7.2;
    const steps = 36;
    const segLen = (2 * Math.PI * radius) / steps + 0.4;

    const slabGeo = trackDisp(new THREE.BoxGeometry(def.width, 0.55, segLen));
    const railGeo = trackDisp(new THREE.BoxGeometry(0.28, 0.72, segLen));

    for (let i = 0; i < steps; i++) {
      const theta = ((i + 0.5) / steps) * Math.PI * 2;
      const progress = (i + 0.5) / steps;
      const zLocal = -Math.sin(theta) * radius;
      const yLocal = (1 - Math.cos(theta)) * radius - 0.3;
      const xLocal = progress * latOffset;

      const slice = new THREE.Group();
      slice.position.set(xLocal, yLocal, zLocal);
      slice.rotation.x = theta;

      const deck = new THREE.Mesh(slabGeo, i % 4 === 0 ? accentMat : roadMat);
      deck.receiveShadow = true;
      slice.add(deck);

      for (const sx of [-1, 1]) {
        const r = new THREE.Mesh(railGeo, railMat);
        r.position.set(sx * (def.width * 0.5 - 0.15), 0.5, 0);
        slice.add(r);
      }
      group.add(slice);
    }
    return group;
  }

  private syncVehicleMesh(): void {
    if (!this.vehicleRig) return;
    const s = this.physicsState;
    this.vehicleRig.root.position.copy(s.position);
    this.vehicleRig.root.quaternion.copy(s.quaternion);

    // Update articulated wheel steering, spin & suspension struts
    for (let i = 0; i < this.vehicleRig.wheels.length; i++) {
      const w = this.vehicleRig.wheels[i];
      const comp = s.wheelCompressions[i];
      w.anchor.position.y = w.restLocalY + comp;
      if (w.isFront) {
        w.steerPivot.rotation.y = s.steerAngle;
      }
      w.spinGroup.rotation.x = s.wheelSpin;
      // Compress coil-over spring visually
      w.springMesh.scale.y = THREE.MathUtils.clamp(1 - comp * 1.4, 0.62, 1.35);
    }

    // Reactive brake lights & dynamic nitro exhaust cones
    this.vehicleRig.brakeLightMaterial.emissiveIntensity = this.input.brake ? 2.4 : 0.45;
    for (const flame of this.vehicleRig.nitroFlames) {
      flame.visible = s.isBoosting && this.mode === 'playing';
      if (flame.visible) {
        const flicker = 0.82 + Math.sin(this.elapsedTotal * 48) * 0.25;
        flame.scale.set(1, flicker, 1);
      }
    }

    // Contact shadow fades smoothly as truck launches into the air
    const shadowMat = this.vehicleRig.contactShadow.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = s.grounded ? 0.5 : Math.max(0, 0.35 - s.airborneTime * 0.4);
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'showroom') {
      if (!this.isDraggingOrbit) {
        this.showroomAngle += dt * 0.28;
      }
      const p = this.physicsState.position;
      const dist = 8.4;
      _camTargetPos.set(
        p.x + Math.sin(this.showroomAngle) * dist,
        p.y + 3.4,
        p.z + Math.cos(this.showroomAngle) * dist
      );
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-6 * dt));
      _camLookAt.set(p.x, p.y + 1.45, p.z);
      _curLookAt.lerp(_camLookAt, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(_curLookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const s = this.physicsState;
    const distScale =
      this.settings.cameraDistance === 'close'
        ? 0.84
        : this.settings.cameraDistance === 'far'
          ? 1.24
          : 1.0;

    _vehicleFwd.set(0, 0, -1).applyQuaternion(s.quaternion);
    _vehicleUp.set(0, 1, 0).applyQuaternion(s.quaternion);
    _vehicleRight.set(1, 0, 0).applyQuaternion(s.quaternion);

    // For loops, use flat heading behind the loop so camera stays steady & exhilarating
    if (s.inLoop) {
      const seg = s.inLoop;
      _camTargetPos
        .copy(s.position)
        .addScaledVector(seg.forwardDir, -14 * distScale)
        .addScaledVector(seg.rightDir, 9)
        .add(new THREE.Vector3(0, 6, 0));
      _camLookAt.copy(s.position).add(new THREE.Vector3(0, 1.5, 0));
    } else if (this.cameraMode === 'hood') {
      _camTargetPos
        .copy(s.position)
        .addScaledVector(_vehicleUp, 2.15)
        .addScaledVector(_vehicleFwd, 0.65);
      _camLookAt.copy(_camTargetPos).addScaledVector(_vehicleFwd, 18);
    } else {
      const yaw = s.yaw + (this.cameraMode === 'orbit' ? this.orbitYawOffset : 0);
      const backX = Math.sin(yaw);
      const backZ = Math.cos(yaw);

      const baseDist =
        this.cameraMode === 'far'
          ? 13.5
          : this.cameraMode === 'high'
            ? 12.2
            : 10.2;
      const baseHeight =
        this.cameraMode === 'high'
          ? 7.8
          : this.cameraMode === 'far'
            ? 5.6
            : 4.55;

      // Lift camera smoothly during jumps so landing platform is clearly visible
      const jumpLift = s.grounded ? 0 : Math.min(2.8, s.airborneTime * 2.2);
      const speedPull = THREE.MathUtils.clamp(Math.abs(s.speedForward) / 40, 0, 1) * 1.4;

      _camTargetPos.set(
        s.position.x + backX * (baseDist + speedPull) * distScale,
        s.position.y + (baseHeight + jumpLift) * distScale,
        s.position.z + backZ * (baseDist + speedPull) * distScale
      );

      _camLookAt.set(
        s.position.x - backX * 7.5,
        s.position.y + 1.55 - (s.grounded ? 0 : 0.7),
        s.position.z - backZ * 7.5
      );
    }

    const posLambda = this.cameraMode === 'hood' ? 28 : 7.8;
    const lookLambda = this.cameraMode === 'hood' ? 28 : 11.5;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, posLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, posLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, posLambda, dt);

    _curLookAt.x = THREE.MathUtils.damp(_curLookAt.x, _camLookAt.x, lookLambda, dt);
    _curLookAt.y = THREE.MathUtils.damp(_curLookAt.y, _camLookAt.y, lookLambda, dt);
    _curLookAt.z = THREE.MathUtils.damp(_curLookAt.z, _camLookAt.z, lookLambda, dt);

    this.camera.lookAt(_curLookAt);

    // Speed & Nitro FOV widen cue
    const speedNorm = THREE.MathUtils.clamp(Math.abs(s.speedForward) / 45, 0, 1);
    const targetFov = 61 + speedNorm * 7 + (s.isBoosting ? 8.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const s = this.physicsState;
    const finPos = this.currentLevel.finish.position;
    const dx = s.position.x - finPos[0];
    const dz = s.position.z - finPos[2];
    const distRem = Math.hypot(dx, dz);
    const progressPct = THREE.MathUtils.clamp(
      (1 - distRem / this.startToFinishDist) * 100,
      0,
      100
    );

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(Math.abs(s.speedForward) * 3.6),
      nitro: Math.round(s.nitro),
      isBoosting: s.isBoosting,
      coinsCollected: s.coinsCollected.size,
      totalCoins: this.currentLevel.coins.length,
      timeElapsed: this.levelTimeElapsed,
      timeRemaining: Math.max(0, this.currentLevel.timeLimit - this.levelTimeElapsed),
      checkpointIndex: s.highestCheckpoint + 1,
      totalCheckpoints: this.currentLevel.checkpoints.length,
      airborneTime: s.airborneTime,
      cameraMode: this.cameraMode,
      statusBanner: this.statusBanner,
      progressPct,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(0.06, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    if (this.mode !== 'paused') {
      this.elapsedTotal += rawDt;

      // Animate boost pad scrolling chevrons
      this.textures.boostPad.offset.y -= rawDt * 1.8;

      // Animate spinning coins
      for (let i = 0; i < this.coinMeshes.length; i++) {
        const cm = this.coinMeshes[i];
        if (!cm.visible) continue;
        cm.rotation.y = this.elapsedTotal * 2.8 + i * 0.5;
        cm.position.y = this.currentLevel.coins[i].position[1] + Math.sin(this.elapsedTotal * 3.2 + i) * 0.22;
      }

      // Moving platforms always animate softly
      updateMovingSegments(this.runtimeSegments, this.elapsedTotal);

      if (this.mode === 'playing') {
        this.levelTimeElapsed += rawDt;

        // Banner countdown
        if (this.statusBannerTimer > 0) {
          this.statusBannerTimer -= rawDt;
          if (this.statusBannerTimer <= 0) {
            this.statusBanner = null;
          }
        }

        // Fixed physics substeps for ultra-stable ramp & moving-platform collisions
        const spec = getVehicleSpec(this.currentVehicleId);
        const eff = getEffectiveVehicleStats(spec, this.currentUpgrades);
        const physConfig: VehiclePhysicsConfig = {
          ...eff,
          steeringSensitivity: this.settings.steeringSensitivity,
        };

        const subStep = 1 / 60;
        let remaining = rawDt;
        let steps = 0;
        while (remaining > 0.0001 && steps < 4) {
          const dtStep = Math.min(remaining, subStep);
          stepVehiclePhysics(
            this.physicsState,
            this.input,
            physConfig,
            this.currentLevel,
            this.runtimeSegments,
            dtStep,
            {
              onCoinPickup: (idx) => {
                if (this.coinMeshes[idx]) {
                  this.coinMeshes[idx].visible = false;
                  const cp = this.currentLevel.coins[idx].position;
                  _particleOrigin.set(cp[0], cp[1], cp[2]);
                  for (let k = 0; k < 6; k++) {
                    this.spawnParticle(
                      _particleOrigin,
                      (Math.random() - 0.5) * 8,
                      2 + Math.random() * 5,
                      (Math.random() - 0.5) * 8,
                      0xfacc15,
                      0.45,
                      0.48
                    );
                  }
                }
                this.sound.playCoin();
              },
              onCheckpoint: (cpId) => {
                const vis = this.checkpointVisuals.find((v) => v.id === cpId);
                if (vis) {
                  vis.bannerMat.color.setHex(0x22c55e);
                  vis.bannerMat.emissive.setHex(0x16a34a);
                }
                this.showBanner('Checkpoint Reached', 1.7);
                this.sound.playCheckpoint();
              },
              onBoostPad: () => {
                this.showBanner('Nitro Boost Pad!', 1.2);
                this.sound.playBoostPad();
              },
              onJump: () => {
                this.sound.playJump();
              },
              onLanding: (strength) => {
                this.sound.playImpact(strength);
                _particleOrigin.copy(this.physicsState.position);
                for (let k = 0; k < 6; k++) {
                  this.spawnParticle(
                    _particleOrigin,
                    (Math.random() - 0.5) * 6,
                    1 + Math.random() * 2.5,
                    (Math.random() - 0.5) * 6,
                    0xd6c7b2,
                    0.55,
                    0.45
                  );
                }
              },
              onFallRecover: () => {
                this.showBanner('Back on Track', 1.6);
                this.sound.playImpact(0.5);
              },
              onFinish: () => {
                this.handleLevelComplete();
              },
            }
          );
          remaining -= dtStep;
          steps++;
        }

        // Emit Nitro exhaust & tire dust particles
        if (this.physicsState.isBoosting && Math.random() < 0.7) {
          _vehicleFwd.set(0, 0, -1).applyQuaternion(this.physicsState.quaternion);
          _particleOrigin
            .copy(this.physicsState.position)
            .addScaledVector(_vehicleFwd, -2.3)
            .add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.9, (Math.random() - 0.5) * 0.4));
          this.spawnParticle(
            _particleOrigin,
            -_vehicleFwd.x * 8 + (Math.random() - 0.5) * 2,
            1.2,
            -_vehicleFwd.z * 8 + (Math.random() - 0.5) * 2,
            Math.random() > 0.35 ? 0x38bdf8 : 0xf59e0b,
            0.55,
            0.34
          );
        } else if (this.physicsState.grounded && Math.abs(this.physicsState.speedForward) > 10 && Math.random() < 0.35) {
          _vehicleFwd.set(0, 0, -1).applyQuaternion(this.physicsState.quaternion);
          _particleOrigin
            .copy(this.physicsState.position)
            .addScaledVector(_vehicleFwd, -1.9)
            .add(new THREE.Vector3((Math.random() - 0.5) * 1.7, 0.25, 0));
          this.spawnParticle(
            _particleOrigin,
            (Math.random() - 0.5) * 2,
            1.4,
            (Math.random() - 0.5) * 2,
            0xcbd5e1,
            0.42,
            0.38
          );
        }

        // Update dynamic driving audio
        this.sound.updateVehicleAudio(
          Math.abs(this.physicsState.speedForward) / eff.topSpeed,
          this.input.gas,
          this.input.brake,
          this.physicsState.isBoosting,
          this.physicsState.grounded
        );

        // Check timer failure
        if (!this.physicsState.finished && this.levelTimeElapsed >= this.currentLevel.timeLimit) {
          this.handleLevelFailed();
        }

        // Throttled HUD updates (~15 Hz for crisp, low-overhead React rendering)
        this.hudEmitAccum += rawDt;
        if (this.hudEmitAccum >= 0.065) {
          this.hudEmitAccum = 0;
          this.emitHud();
        }
      }

      this.syncVehicleMesh();
      this.updateParticles(rawDt);

      // Move sun shadow frustum smoothly with vehicle so shadows stay sharp everywhere
      _focusPos.copy(this.physicsState.position);
      this.sunLight.position.set(_focusPos.x + 55, _focusPos.y + 95, _focusPos.z + 45);
      this.sunLight.target.position.copy(_focusPos);
      this.sunLight.target.updateMatrixWorld();

      this.environment.update(
        rawDt,
        this.elapsedTotal,
        _focusPos,
        this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog : null,
        this.sunLight
      );
    } else {
      // Allow live weather transitions when previewing toggles from Pause -> Settings
      _focusPos.copy(this.physicsState.position);
      this.environment.update(
        rawDt,
        this.elapsedTotal,
        _focusPos,
        this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog : null,
        this.sunLight
      );
    }

    this.updateCamera(rawDt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private handleLevelComplete(): void {
    this.sound.setDrivingActive(false);
    this.sound.playLevelComplete();

    // Celebratory burst at finish line
    _particleOrigin.copy(this.physicsState.position).add(new THREE.Vector3(0, 2, 0));
    for (let i = 0; i < 18; i++) {
      this.spawnParticle(
        _particleOrigin,
        (Math.random() - 0.5) * 14,
        4 + Math.random() * 9,
        (Math.random() - 0.5) * 14,
        i % 3 === 0 ? 0xfacc15 : i % 3 === 1 ? 0x38bdf8 : 0x22c55e,
        0.65,
        0.9
      );
    }

    const lvl = this.currentLevel;
    const t = this.levelTimeElapsed;
    const coinsCollected = this.physicsState.coinsCollected.size;
    const coinValue = coinsCollected * 10;
    let stars = 1;
    if (t <= lvl.parTimeSilver) stars = 2;
    if (t <= lvl.parTimeGold) stars = 3;

    const bonusCoins = lvl.rewardCoins + stars * 25;
    this.mode = 'paused';
    this.emitHud();

    this.callbacks.onLevelComplete({
      levelId: lvl.id,
      completed: true,
      timeElapsed: t,
      coinsCollected,
      totalCoins: lvl.coins.length,
      bonusCoins,
      totalEarned: coinValue + bonusCoins,
      stars,
      isNewBest: false, // Computed against SaveData in App
      unlockedNext: lvl.id < 10,
    });
  }

  private handleLevelFailed(): void {
    this.sound.setDrivingActive(false);
    this.sound.playImpact(0.8);
    this.mode = 'paused';
    this.emitHud();

    this.callbacks.onLevelFailed({
      levelId: this.currentLevel.id,
      completed: false,
      reason: 'timeout',
      timeElapsed: this.levelTimeElapsed,
      coinsCollected: this.physicsState.coinsCollected.size,
      totalCoins: this.currentLevel.coins.length,
      bonusCoins: 0,
      totalEarned: this.physicsState.coinsCollected.size * 5,
      stars: 0,
      isNewBest: false,
      unlockedNext: false,
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.clearTrackGroup();
    this.vehicleRig?.dispose();
    this.environment.dispose();
    this.textures.dispose();
    this.particles.forEach((p) => {
      p.mat.dispose();
    });
    if (this.particles[0]) {
      this.particles[0].mesh.geometry.dispose();
    }

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
