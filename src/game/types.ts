export type ScreenId =
  | 'loading'
  | 'menu'
  | 'levels'
  | 'vehicles'
  | 'garage'
  | 'playing'
  | 'paused'
  | 'complete'
  | 'failed'
  | 'settings';

export type VehicleId =
  | 'monster_truck'
  | 'offroad_jeep'
  | 'racing_suv'
  | 'heavy_monster'
  | 'sports_offroad';

export type UpgradeKey = 'wheels' | 'engine' | 'speed' | 'nitro';

export interface VehicleUpgradeLevels {
  wheels: number; // 1..5
  engine: number; // 1..5
  speed: number; // 1..5
  nitro: number; // 1..5
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  category: string;
  price: number;
  defaultColor: string;
  description: string;
  baseStats: {
    topSpeed: number; // m/s
    acceleration: number; // m/s^2
    handling: number; // rad/s base turn rate
    nitroPower: number; // extra thrust
    nitroCapacity: number; // seconds of boost
    wheelRadius: number;
    chassisHeight: number;
    wheelBase: number;
    trackWidth: number;
  };
}

export interface PaintSwatch {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
  price: number;
}

export type CameraMode = 'chase' | 'far' | 'high' | 'hood' | 'orbit';

export type WeatherMode = 'off' | 'auto' | 'snow' | 'fog';

export interface GameSettings {
  sfxVolume: number; // 0..1
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  cameraDistance: 'close' | 'standard' | 'far';
  steeringSensitivity: number; // 0.6..1.5
  graphicsQuality: 'high' | 'performance';
  weatherMode: WeatherMode;
}

export interface LevelProgress {
  bestTime: number | null;
  stars: number; // 0..3
  bestCoins: number;
}

export interface SaveData {
  coins: number;
  unlockedLevel: number; // 1..10
  lastPlayedLevel: number; // 1..10
  selectedVehicle: VehicleId;
  ownedVehicles: VehicleId[];
  vehicleColors: Record<VehicleId, string>;
  ownedColors: string[];
  upgrades: Record<VehicleId, VehicleUpgradeLevels>;
  levelRecords: Record<number, LevelProgress>;
  settings: GameSettings;
}

export type TrackSegmentType =
  | 'wooden_bridge'
  | 'circular_track'
  | 'floating_platform'
  | 'narrow_road'
  | 'sky_road'
  | 'steep_ramp'
  | 'boost_pad'
  | 'moving_platform'
  | 'loop_track';

export interface TrackSegmentDef {
  id: string;
  type: TrackSegmentType;
  position: [number, number, number];
  rotationY: number; // radians, 0 = faces -Z
  pitch?: number; // radians, positive tilts front UP
  roll?: number; // radians, banking
  width: number;
  length: number;
  thickness?: number;
  guardRails?: boolean;
  color?: string;
  // Moving platform config
  moveAxis?: 'x' | 'y' | 'z';
  moveRange?: number;
  moveSpeed?: number;
  movePhase?: number;
  // Vertical stunt loop config
  loopRadius?: number;
  loopLateralOffset?: number;
}

export interface CheckpointDef {
  id: number;
  position: [number, number, number];
  rotationY: number;
  width: number;
}

export interface CoinDef {
  position: [number, number, number];
}

export interface LevelDef {
  id: number;
  name: string;
  subtitle: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
  timeLimit: number; // seconds
  parTimeGold: number;
  parTimeSilver: number;
  rewardCoins: number;
  skyTopColor: string;
  skyHorizonColor: string;
  startPosition: [number, number, number];
  startRotationY: number;
  fallY: number;
  segments: TrackSegmentDef[];
  checkpoints: CheckpointDef[];
  finish: {
    position: [number, number, number];
    rotationY: number;
    width: number;
  };
  coins: CoinDef[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
  nitro: boolean;
}

export interface HudSnapshot {
  speedKmh: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  coinsCollected: number;
  totalCoins: number;
  timeElapsed: number;
  timeRemaining: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  airborneTime: number;
  cameraMode: CameraMode;
  statusBanner: string | null;
  progressPct: number;
}

export interface LevelResult {
  levelId: number;
  completed: boolean;
  reason?: 'timeout';
  timeElapsed: number;
  coinsCollected: number;
  totalCoins: number;
  bonusCoins: number;
  totalEarned: number;
  stars: number;
  isNewBest: boolean;
  unlockedNext: boolean;
}
