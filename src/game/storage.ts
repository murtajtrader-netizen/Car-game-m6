import {
  GameSettings,
  LevelResult,
  PaintSwatch,
  SaveData,
  UpgradeKey,
  VehicleId,
  VehicleUpgradeLevels,
} from './types';

const STORAGE_KEY = 'skyline_summit_save_v1';

export const PAINT_SWATCHES: PaintSwatch[] = [
  { id: 'crimson', name: 'Crimson Flame', hex: '#D92D20', accentHex: '#F59E0B', price: 0 },
  { id: 'cobalt', name: 'Cobalt Storm', hex: '#1D6AE5', accentHex: '#38BDF8', price: 0 },
  { id: 'alpine_gold', name: 'Alpine Gold', hex: '#EAB308', accentHex: '#1E293B', price: 120 },
  { id: 'forest', name: 'Pine Recon', hex: '#15803D', accentHex: '#A3E635', price: 120 },
  { id: 'arctic', name: 'Arctic White', hex: '#E2E8F0', accentHex: '#0284C7', price: 150 },
  { id: 'sunset', name: 'Canyon Orange', hex: '#EA580C', accentHex: '#FDE047', price: 180 },
  { id: 'obsidian', name: 'Obsidian Matte', hex: '#1E293B', accentHex: '#F97316', price: 220 },
  { id: 'lime', name: 'Summit Lime', hex: '#65A30D', accentHex: '#0F172A', price: 240 },
];

export const DEFAULT_UPGRADES = (): VehicleUpgradeLevels => ({
  wheels: 1,
  engine: 1,
  speed: 1,
  nitro: 1,
});

export const DEFAULT_SETTINGS: GameSettings = {
  sfxVolume: 0.75,
  musicEnabled: true,
  musicVolume: 0.4,
  cameraDistance: 'standard',
  steeringSensitivity: 1.0,
  graphicsQuality: 'high',
  weatherMode: 'auto',
};

export function createInitialSaveData(): SaveData {
  return {
    coins: 250,
    unlockedLevel: 1,
    lastPlayedLevel: 1,
    selectedVehicle: 'monster_truck',
    ownedVehicles: ['monster_truck'],
    vehicleColors: {
      monster_truck: '#D92D20',
      offroad_jeep: '#15803D',
      racing_suv: '#1D6AE5',
      heavy_monster: '#EA580C',
      sports_offroad: '#EAB308',
    },
    ownedColors: ['#D92D20', '#1D6AE5'],
    upgrades: {
      monster_truck: DEFAULT_UPGRADES(),
      offroad_jeep: DEFAULT_UPGRADES(),
      racing_suv: DEFAULT_UPGRADES(),
      heavy_monster: DEFAULT_UPGRADES(),
      sports_offroad: DEFAULT_UPGRADES(),
    },
    levelRecords: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSaveData();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createInitialSaveData();
    return {
      ...base,
      ...parsed,
      ownedVehicles: Array.isArray(parsed.ownedVehicles) && parsed.ownedVehicles.length > 0
        ? parsed.ownedVehicles
        : base.ownedVehicles,
      ownedColors: Array.isArray(parsed.ownedColors) && parsed.ownedColors.length > 0
        ? parsed.ownedColors
        : base.ownedColors,
      vehicleColors: { ...base.vehicleColors, ...(parsed.vehicleColors || {}) },
      upgrades: {
        monster_truck: { ...base.upgrades.monster_truck, ...(parsed.upgrades?.monster_truck || {}) },
        offroad_jeep: { ...base.upgrades.offroad_jeep, ...(parsed.upgrades?.offroad_jeep || {}) },
        racing_suv: { ...base.upgrades.racing_suv, ...(parsed.upgrades?.racing_suv || {}) },
        heavy_monster: { ...base.upgrades.heavy_monster, ...(parsed.upgrades?.heavy_monster || {}) },
        sports_offroad: { ...base.upgrades.sports_offroad, ...(parsed.upgrades?.sports_offroad || {}) },
      },
      levelRecords: parsed.levelRecords || {},
      settings: { ...base.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return createInitialSaveData();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in private contexts
  }
}

export function getUpgradeCost(currentLevel: number): number {
  if (currentLevel >= 5) return 0;
  const costs = [0, 100, 220, 380, 580];
  return costs[currentLevel] ?? 600;
}

export function applyLevelCompletion(
  save: SaveData,
  result: LevelResult,
  maxLevels: number
): SaveData {
  const prevRecord = save.levelRecords[result.levelId] || {
    bestTime: null,
    stars: 0,
    bestCoins: 0,
  };

  const bestTime =
    prevRecord.bestTime === null
      ? result.timeElapsed
      : Math.min(prevRecord.bestTime, result.timeElapsed);

  const nextUnlocked = Math.min(maxLevels, Math.max(save.unlockedLevel, result.levelId + 1));

  const updated: SaveData = {
    ...save,
    coins: save.coins + result.totalEarned,
    unlockedLevel: nextUnlocked,
    lastPlayedLevel: Math.min(maxLevels, result.levelId),
    levelRecords: {
      ...save.levelRecords,
      [result.levelId]: {
        bestTime,
        stars: Math.max(prevRecord.stars, result.stars),
        bestCoins: Math.max(prevRecord.bestCoins, result.coinsCollected),
      },
    },
  };
  persistSaveData(updated);
  return updated;
}

export function upgradeVehicleStat(
  save: SaveData,
  vehicleId: VehicleId,
  stat: UpgradeKey
): SaveData | null {
  const current = save.upgrades[vehicleId][stat];
  if (current >= 5) return null;
  const cost = getUpgradeCost(current);
  if (save.coins < cost) return null;

  const updated: SaveData = {
    ...save,
    coins: save.coins - cost,
    upgrades: {
      ...save.upgrades,
      [vehicleId]: {
        ...save.upgrades[vehicleId],
        [stat]: current + 1,
      },
    },
  };
  persistSaveData(updated);
  return updated;
}
