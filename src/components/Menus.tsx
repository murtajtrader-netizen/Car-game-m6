import React, { useState } from 'react';
import {
  ArrowLeft,
  Car,
  Check,
  CloudSnow,
  Coins,
  Flag,
  Gauge,
  Lock,
  Play,
  RotateCcw,
  Settings,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { LEVELS } from '../game/levels';
import { getUpgradeCost, PAINT_SWATCHES } from '../game/storage';
import {
  GameSettings,
  LevelResult,
  SaveData,
  ScreenId,
  UpgradeKey,
  VehicleId,
  WeatherMode,
} from '../game/types';
import { getEffectiveVehicleStats, getVehicleSpec, VEHICLE_SPECS } from '../game/vehicles';

function formatTime(sec: number | null): string {
  if (sec === null) return '--:--.-';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  const tenths = Math.floor((sec * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/* 1. LOADING SCREEN */
export const LoadingScreen: React.FC<{ progress: number }> = ({ progress }) => (
  <div className="fixed inset-0 z-30 bg-[#0B1220] flex flex-col items-center justify-center p-6">
    <div className="max-w-md w-full flex flex-col items-center text-center">
      <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
        SKYLINE <span className="text-amber-400">SUMMIT</span>
      </div>
      <p className="mt-2 text-sm text-slate-400">
        3D Mountain Stunt Monster Truck Racing
      </p>
      <div className="mt-8 w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-white/10">
        <div
          className="h-full bg-amber-400 transition-all duration-200"
          style={{ width: `${Math.min(100, Math.round(progress))}%` }}
        />
      </div>
      <div className="mt-3 text-xs text-slate-400 tabular-nums">
        Preparing alpine tracks and 3D vehicles · {Math.min(100, Math.round(progress))}%
      </div>
    </div>
  </div>
);

/* 2. MAIN MENU (Unobstructed 3D Truck Showcase in Center!) */
interface MainMenuProps {
  save: SaveData;
  onPlay: () => void;
  onNavigate: (screen: ScreenId) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({ save, onPlay, onNavigate }) => {
  const activeVehicle = getVehicleSpec(save.selectedVehicle);
  const totalStars = Object.values(save.levelRecords).reduce((sum, r) => sum + r.stars, 0);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar: Brand Wordmark + Coins & Progress */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
            SKYLINE <span className="text-amber-400">SUMMIT</span>
          </h1>
          <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm font-medium text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
            <span>{activeVehicle.name}</span>
            <span aria-hidden="true">·</span>
            <span>Level {save.unlockedLevel} of {LEVELS.length}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{totalStars}/30 Stars</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 pointer-events-auto">
          <div className="h-11 px-4 rounded-lg bg-[#0B1220]/88 border border-white/15 flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-display text-lg font-bold text-amber-300 tabular-nums">
              {save.coins.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Settings"
            className="h-11 w-11 rounded-lg bg-[#0B1220]/88 border border-white/15 text-slate-200 hover:bg-[#162238] flex items-center justify-center cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom Unified Action Dock (Zero Occlusion of Center 3D Vehicle) */}
      <div className="flex flex-col items-center gap-3 pointer-events-auto pb-1">
        <div className="text-xs text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
          Drag anywhere on screen to inspect truck · Works offline with auto-save
        </div>
        <div className="w-full max-w-3xl p-2.5 rounded-2xl bg-[#0B1220]/90 border border-white/15 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onPlay}
            className="flex-1 min-w-[160px] h-13 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display text-lg font-bold tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>PLAY LEVEL {save.lastPlayedLevel}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('levels')}
            className="flex-1 sm:flex-none h-13 px-5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-4 h-4 text-sky-400" />
            <span>Levels</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('vehicles')}
            className="flex-1 sm:flex-none h-13 px-5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Car className="w-4 h-4 text-amber-400" />
            <span>Vehicles</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('garage')}
            className="flex-1 sm:flex-none h-13 px-5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wrench className="w-4 h-4 text-emerald-400" />
            <span>Garage</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* 3. LEVEL SELECTION (10 Handcrafted Levels) */
interface LevelSelectProps {
  save: SaveData;
  onSelectLevel: (levelId: number) => void;
  onBack: () => void;
}

export const LevelSelectScreen: React.FC<LevelSelectProps> = ({
  save,
  onSelectLevel,
  onBack,
}) => (
  <div className="fixed inset-0 z-20 bg-[#0B1220]/90 flex flex-col p-4 sm:p-6">
    <div className="max-w-5xl w-full mx-auto flex flex-col h-full">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-11 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-white flex items-center gap-2 text-sm font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Select Mountain Course
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Complete each track to unlock the next high-altitude stunt course
            </p>
          </div>
        </div>

        <div className="h-11 px-4 rounded-lg bg-slate-900 border border-white/10 flex items-center gap-2 shrink-0">
          <Coins className="w-4 h-4 text-amber-400" />
          <span className="font-display text-base font-bold text-amber-300 tabular-nums">
            {save.coins.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="menu-scroll flex-1 overflow-y-auto py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {LEVELS.map((lvl) => {
          const unlocked = lvl.id <= save.unlockedLevel;
          const record = save.levelRecords[lvl.id];
          const stars = record?.stars ?? 0;

          return (
            <button
              key={lvl.id}
              type="button"
              disabled={!unlocked}
              onClick={() => unlocked && onSelectLevel(lvl.id)}
              className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                unlocked
                  ? 'bg-[#121C2E] border-white/15 hover:border-amber-400/70 hover:bg-[#162338] cursor-pointer'
                  : 'bg-[#0D1524]/70 border-white/5 opacity-60 cursor-not-allowed'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold tracking-wider text-amber-400 uppercase">
                    Level {String(lvl.id).padStart(2, '0')} · {lvl.difficulty}
                  </span>
                  {unlocked ? (
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          className={`w-4 h-4 ${
                            n <= stars
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <Lock className="w-4 h-4 text-slate-500" />
                  )}
                </div>

                <h3 className="mt-1.5 font-display text-xl font-bold text-white">
                  {lvl.name}
                </h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {lvl.subtitle}
                </p>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300 tabular-nums">
                <span>Best: {formatTime(record?.bestTime ?? null)}</span>
                <span className="text-amber-300 font-semibold">+{lvl.rewardCoins} coins</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  </div>
);

/* 4. CAR SELECTION (Live 3D Showroom + Bottom Dock) */
interface VehicleSelectProps {
  save: SaveData;
  previewVehicle: VehicleId;
  onPreviewVehicle: (id: VehicleId) => void;
  onSelectOrBuy: (id: VehicleId) => void;
  onOpenGarage: () => void;
  onBack: () => void;
}

export const VehicleSelectScreen: React.FC<VehicleSelectProps> = ({
  save,
  previewVehicle,
  onPreviewVehicle,
  onSelectOrBuy,
  onOpenGarage,
  onBack,
}) => {
  const spec = getVehicleSpec(previewVehicle);
  const owned = save.ownedVehicles.includes(previewVehicle);
  const equipped = save.selectedVehicle === previewVehicle;
  const canAfford = save.coins >= spec.price;
  const stats = getEffectiveVehicleStats(spec, save.upgrades[previewVehicle]);

  const statRows = [
    { label: 'Top Speed', pct: Math.min(100, Math.round((stats.topSpeed / 56) * 100)) },
    { label: 'Engine', pct: Math.min(100, Math.round((stats.acceleration / 44) * 100)) },
    { label: 'Handling', pct: Math.min(100, Math.round((stats.handling / 3.4) * 100)) },
    { label: 'Nitro', pct: Math.min(100, Math.round((stats.nitroPower / 33) * 100)) },
  ];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 pointer-events-auto">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-11 px-3.5 rounded-lg bg-[#0B1220]/88 border border-white/15 text-white hover:bg-[#162238] flex items-center gap-2 text-sm font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div className="px-3.5 py-2 rounded-lg bg-[#0B1220]/88 border border-white/15">
            <div className="font-display text-lg font-bold text-white leading-tight">
              {spec.name}
            </div>
            <div className="text-xs text-slate-400">{spec.category}</div>
          </div>
        </div>

        <div className="h-11 px-4 rounded-lg bg-[#0B1220]/88 border border-white/15 flex items-center gap-2">
          <Coins className="w-4 h-4 text-amber-400" />
          <span className="font-display text-base font-bold text-amber-300 tabular-nums">
            {save.coins.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Bottom Dock: Vehicle Tabs + Specs + Equip/Unlock */}
      <div className="max-w-4xl w-full mx-auto rounded-2xl bg-[#0B1220]/92 border border-white/15 p-4 pointer-events-auto flex flex-col gap-3.5">
        {/* Vehicle Switcher Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {VEHICLE_SPECS.map((v) => {
            const isOwned = save.ownedVehicles.includes(v.id);
            const isSelected = previewVehicle === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onPreviewVehicle(v.id)}
                className={`px-3.5 py-2 rounded-lg border text-left shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-400 text-white'
                    : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold whitespace-nowrap">{v.name}</div>
                <div className="text-[11px] text-slate-400 whitespace-nowrap">
                  {isOwned ? v.category : `${v.price} coins`}
                </div>
              </button>
            );
          })}
        </div>

        {/* Stat Bars + Primary CTA */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-7 grid grid-cols-2 gap-x-5 gap-y-2">
            {statRows.map((s) => (
              <div key={s.label}>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>{s.label}</span>
                  <span className="font-display font-bold tabular-nums">{s.pct}</span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${s.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="md:col-span-5 flex items-center gap-2.5 justify-end">
            {owned && (
              <button
                type="button"
                onClick={onOpenGarage}
                className="h-12 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4 text-emerald-400" />
                <span>Upgrade</span>
              </button>
            )}

            <button
              type="button"
              disabled={!owned && !canAfford}
              onClick={() => onSelectOrBuy(previewVehicle)}
              className={`flex-1 h-12 px-5 rounded-xl font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                equipped
                  ? 'bg-emerald-600 text-white cursor-default'
                  : owned
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                    : canAfford
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {equipped ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>EQUIPPED</span>
                </>
              ) : owned ? (
                <span>SELECT TRUCK</span>
              ) : (
                <>
                  <Coins className="w-4 h-4" />
                  <span>UNLOCK · {spec.price}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 5. GARAGE (Live 3D Paint & Upgrades) */
interface GarageProps {
  save: SaveData;
  onSelectColor: (hex: string, price: number) => void;
  onUpgrade: (stat: UpgradeKey) => void;
  onOpenVehicles: () => void;
  onBack: () => void;
}

export const GarageScreen: React.FC<GarageProps> = ({
  save,
  onSelectColor,
  onUpgrade,
  onOpenVehicles,
  onBack,
}) => {
  const [tab, setTab] = useState<'upgrades' | 'paint'>('upgrades');
  const vehicleId = save.selectedVehicle;
  const spec = getVehicleSpec(vehicleId);
  const up = save.upgrades[vehicleId];
  const currentHex = save.vehicleColors[vehicleId];

  const upgradeItems: Array<{ key: UpgradeKey; label: string; desc: string }> = [
    { key: 'wheels', label: 'Wheels & Grip', desc: 'Cornering & landing control' },
    { key: 'engine', label: 'Engine Torque', desc: 'Hill climb & launch thrust' },
    { key: 'speed', label: 'Top Speed', desc: 'Higher ramp launch velocity' },
    { key: 'nitro', label: 'Nitro System', desc: 'Longer & stronger boost' },
  ];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 pointer-events-auto">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-11 px-3.5 rounded-lg bg-[#0B1220]/88 border border-white/15 text-white hover:bg-[#162238] flex items-center gap-2 text-sm font-medium cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div className="px-3.5 py-2 rounded-lg bg-[#0B1220]/88 border border-white/15">
            <div className="font-display text-lg font-bold text-white leading-tight">
              Garage · {spec.name}
            </div>
            <div className="text-xs text-slate-400">Drag 3D view to inspect upgrades</div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenVehicles}
            className="h-11 px-3.5 rounded-lg bg-[#0B1220]/88 border border-white/15 text-slate-200 hover:bg-[#162238] text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Car className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Switch Vehicle</span>
          </button>
          <div className="h-11 px-4 rounded-lg bg-[#0B1220]/88 border border-white/15 flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-display text-base font-bold text-amber-300 tabular-nums">
              {save.coins.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Dock Customization Panel */}
      <div className="max-w-4xl w-full mx-auto rounded-2xl bg-[#0B1220]/92 border border-white/15 p-4 pointer-events-auto flex flex-col gap-3.5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => setTab('upgrades')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'upgrades' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Performance Upgrades
            </button>
            <button
              type="button"
              onClick={() => setTab('paint')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'paint' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Paint Shop
            </button>
          </div>
        </div>

        {tab === 'upgrades' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {upgradeItems.map((item) => {
              const lvl = up[item.key];
              const isMax = lvl >= 5;
              const cost = getUpgradeCost(lvl);
              const canBuy = !isMax && save.coins >= cost;

              return (
                <div
                  key={item.key}
                  className="p-3 rounded-xl bg-slate-900/90 border border-white/10 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between text-sm font-semibold text-white">
                      <span>{item.label}</span>
                      <span className="font-display text-xs text-amber-400 tabular-nums">
                        Lv {lvl}/5
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{item.desc}</p>
                    <div className="flex gap-1 mt-2">
                      {[1, 2, 3, 4, 5].map((bar) => (
                        <div
                          key={bar}
                          className={`h-1.5 flex-1 rounded-sm ${
                            bar <= lvl ? 'bg-amber-400' : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() => onUpgrade(item.key)}
                    className={`h-9 rounded-lg font-display text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 transition-colors ${
                      isMax
                        ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 cursor-default'
                        : canBuy
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? (
                      'MAXED'
                    ) : (
                      <>
                        <Coins className="w-3.5 h-3.5" />
                        <span>UPGRADE · {cost}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {PAINT_SWATCHES.map((sw) => {
              const owned = sw.price === 0 || save.ownedColors.includes(sw.hex);
              const active = currentHex === sw.hex;
              const affordable = save.coins >= sw.price;

              return (
                <button
                  key={sw.id}
                  type="button"
                  disabled={!owned && !affordable}
                  onClick={() => onSelectColor(sw.hex, owned ? 0 : sw.price)}
                  className={`p-2.5 rounded-xl border flex items-center gap-3 text-left transition-colors ${
                    active
                      ? 'bg-slate-800 border-amber-400 cursor-default'
                      : owned || affordable
                        ? 'bg-slate-900/90 border-white/10 hover:border-white/30 cursor-pointer'
                        : 'bg-slate-900/60 border-white/5 opacity-55 cursor-not-allowed'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-lg border border-white/25 shrink-0"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{sw.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {active ? 'Applied' : owned ? 'Owned' : `${sw.price} coins`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* 6. PAUSE MENU */
interface PauseMenuProps {
  levelName: string;
  levelId: number;
  onResume: () => void;
  onRestart: () => void;
  onRecover: () => void;
  onSettings: () => void;
  onExit: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  levelName,
  levelId,
  onResume,
  onRestart,
  onRecover,
  onSettings,
  onExit,
}) => (
  <div className="fixed inset-0 z-30 bg-[#0B1220]/82 flex items-center justify-center p-4">
    <div className="w-full max-w-sm rounded-2xl bg-[#111A2B] border border-white/15 p-6 flex flex-col gap-3">
      <div className="text-center pb-2 border-b border-white/10">
        <div className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
          Level {levelId} · {levelName}
        </div>
        <h2 className="font-display text-3xl font-bold text-white mt-1">PAUSED</h2>
      </div>

      <button
        type="button"
        onClick={onResume}
        className="h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 cursor-pointer"
      >
        <Play className="w-4 h-4 fill-current" />
        <span>RESUME</span>
      </button>

      <button
        type="button"
        onClick={onRecover}
        className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
      >
        <RotateCcw className="w-4 h-4 text-sky-400" />
        <span>Respawn at Checkpoint</span>
      </button>

      <button
        type="button"
        onClick={onRestart}
        className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-sm font-semibold cursor-pointer"
      >
        Restart Level
      </button>

      <button
        type="button"
        onClick={onSettings}
        className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-sm font-semibold cursor-pointer"
      >
        Settings
      </button>

      <button
        type="button"
        onClick={onExit}
        className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 text-sm font-medium cursor-pointer"
      >
        Main Menu
      </button>
    </div>
  </div>
);

/* 7. LEVEL COMPLETE SCREEN */
interface LevelCompleteProps {
  result: LevelResult;
  levelName: string;
  hasNextLevel: boolean;
  onNextLevel: () => void;
  onReplay: () => void;
  onGarage: () => void;
  onMenu: () => void;
}

export const LevelCompleteScreen: React.FC<LevelCompleteProps> = ({
  result,
  levelName,
  hasNextLevel,
  onNextLevel,
  onReplay,
  onGarage,
  onMenu,
}) => (
  <div className="fixed inset-0 z-30 bg-[#0B1220]/84 flex items-center justify-center p-4">
    <div className="w-full max-w-md rounded-2xl bg-[#111A2B] border border-white/15 p-6 flex flex-col gap-4">
      <div className="text-center">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
          <Trophy className="w-4 h-4" />
          <span>Level {result.levelId} Complete · {levelName}</span>
        </div>

        <div className="flex items-center justify-center gap-2 mt-3">
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              className={`w-10 h-10 ${
                n <= result.stars
                  ? 'text-amber-400 fill-amber-400'
                  : 'text-slate-700'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-900/90 border border-white/10 text-sm">
        <div>
          <div className="text-xs text-slate-400">Finish Time</div>
          <div className="font-display text-xl font-bold text-white tabular-nums mt-0.5">
            {formatTime(result.timeElapsed)}
          </div>
          {result.isNewBest && (
            <div className="text-[11px] font-semibold text-emerald-400">New Best Time</div>
          )}
        </div>
        <div>
          <div className="text-xs text-slate-400">Coins Collected</div>
          <div className="font-display text-xl font-bold text-amber-300 tabular-nums mt-0.5">
            {result.coinsCollected} / {result.totalCoins}
          </div>
          <div className="text-[11px] text-slate-400">+{result.bonusCoins} stage bonus</div>
        </div>
      </div>

      <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35">
        <span className="text-sm font-semibold text-amber-200">Total Reward</span>
        <span className="font-display text-xl font-bold text-amber-300 tabular-nums flex items-center gap-1.5">
          <Coins className="w-5 h-5" />+{result.totalEarned}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {hasNextLevel && (
          <button
            type="button"
            onClick={onNextLevel}
            className="h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base tracking-wide cursor-pointer"
          >
            NEXT LEVEL ({result.levelId + 1})
          </button>
        )}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onReplay}
            className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-xs font-semibold cursor-pointer"
          >
            Replay
          </button>
          <button
            type="button"
            onClick={onGarage}
            className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-xs font-semibold cursor-pointer"
          >
            Garage
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 text-xs font-semibold cursor-pointer"
          >
            Menu
          </button>
        </div>
      </div>
    </div>
  </div>
);

/* 8. LEVEL FAILED SCREEN */
interface LevelFailedProps {
  result: LevelResult;
  levelName: string;
  onRetry: () => void;
  onGarage: () => void;
  onMenu: () => void;
}

export const LevelFailedScreen: React.FC<LevelFailedProps> = ({
  result,
  levelName,
  onRetry,
  onGarage,
  onMenu,
}) => (
  <div className="fixed inset-0 z-30 bg-[#0B1220]/84 flex items-center justify-center p-4">
    <div className="w-full max-w-sm rounded-2xl bg-[#111A2B] border border-red-500/30 p-6 flex flex-col gap-4 text-center">
      <div>
        <div className="text-xs font-semibold text-red-400 uppercase tracking-wider">
          Level {result.levelId} · {levelName}
        </div>
        <h2 className="font-display text-3xl font-bold text-white mt-1">TIME EXPIRED</h2>
        <p className="text-sm text-slate-400 mt-1">
          Use Nitro Boost on straights and upgrade Engine & Speed in the Garage.
        </p>
      </div>

      <div className="p-3 rounded-xl bg-slate-900/90 border border-white/10 flex items-center justify-between text-sm">
        <span className="text-slate-400">Coins Collected</span>
        <span className="font-display font-bold text-amber-300 tabular-nums">
          +{result.totalEarned} coins saved
        </span>
      </div>

      <button
        type="button"
        onClick={onRetry}
        className="h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base tracking-wide cursor-pointer"
      >
        RETRY LEVEL
      </button>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onGarage}
          className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-sm font-semibold cursor-pointer"
        >
          Garage
        </button>
        <button
          type="button"
          onClick={onMenu}
          className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 text-sm font-semibold cursor-pointer"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

/* 9. SETTINGS SCREEN */
interface SettingsScreenProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetProgress: () => void;
  onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onChange,
  onResetProgress,
  onBack,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-30 bg-[#0B1220]/65 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#111A2B] border border-white/15 p-6 flex flex-col gap-5 max-h-[92vh] overflow-y-auto menu-scroll">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Gauge className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-2xl font-bold text-white">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="h-10 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium cursor-pointer"
          >
            Done
          </button>
        </div>

        {/* SFX Volume */}
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-slate-200 flex items-center gap-2">
              {settings.sfxVolume > 0 ? <Volume2 className="w-4 h-4 text-sky-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
              Sound Effects
            </span>
            <span className="font-display text-slate-300 tabular-nums">
              {Math.round(settings.sfxVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume}
            onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>

        {/* Music Toggle & Volume */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-200">Background Music</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, musicEnabled: !settings.musicEnabled })}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                settings.musicEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {settings.musicEnabled ? 'On' : 'Off'}
            </button>
          </div>
          {settings.musicEnabled && (
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) => onChange({ ...settings, musicVolume: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          )}
        </div>

        {/* Camera Distance */}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-slate-200">Camera Distance</span>
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-900 border border-white/10">
            {(['close', 'standard', 'far'] as const).map((dist) => (
              <button
                key={dist}
                type="button"
                onClick={() => onChange({ ...settings, cameraDistance: dist })}
                className={`py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  settings.cameraDistance === dist
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {dist}
              </button>
            ))}
          </div>
        </div>

        {/* Steering Sensitivity */}
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-slate-200">Steering Sensitivity</span>
            <span className="font-display text-slate-300 tabular-nums">
              {settings.steeringSensitivity.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min={0.6}
            max={1.5}
            step={0.1}
            value={settings.steeringSensitivity}
            onChange={(e) =>
              onChange({ ...settings, steeringSensitivity: Number(e.target.value) })
            }
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>

        {/* Dynamic Weather Toggle & Atmosphere Mode */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-sm font-medium text-slate-200 flex items-center gap-2">
                <CloudSnow className="w-4 h-4 text-sky-400" />
                Dynamic Weather
              </span>
              <p className="text-xs text-slate-400 mt-0.5">
                {settings.weatherMode === 'off'
                  ? 'Clear alpine skies with full visibility'
                  : settings.weatherMode === 'snow'
                    ? 'Subtle drifting 3D snow particles and frosty haze'
                    : settings.weatherMode === 'fog'
                      ? 'Rolling mountain mist and dense atmospheric fog'
                      : 'Cycles smoothly between alpine snow, fog, and clear skies'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...settings,
                  weatherMode: settings.weatherMode === 'off' ? 'auto' : 'off',
                })
              }
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                settings.weatherMode !== 'off'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {settings.weatherMode !== 'off' ? 'On' : 'Off'}
            </button>
          </div>
          {settings.weatherMode !== 'off' && (
            <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-900 border border-white/10">
              {(
                [
                  { id: 'auto', label: 'Auto Cycle' },
                  { id: 'snow', label: 'Snowfall' },
                  { id: 'fog', label: 'Mountain Fog' },
                ] as Array<{ id: WeatherMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...settings, weatherMode: opt.id })}
                  className={`py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    settings.weatherMode === opt.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Graphics Quality */}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-slate-200">Graphics Quality</span>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900 border border-white/10">
            {(['high', 'performance'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChange({ ...settings, graphicsQuality: q })}
                className={`py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  settings.graphicsQuality === q
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {q === 'high' ? 'High (Shadows)' : 'Performance (Mobile)'}
              </button>
            ))}
          </div>
        </div>

        {/* Local Save Reset */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-slate-200">Local Save Data</div>
            <div className="text-xs text-slate-400">Stored offline on this device</div>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2 rounded-lg bg-red-950/70 hover:bg-red-900/80 border border-red-500/40 text-red-300 text-xs font-semibold cursor-pointer"
            >
              Reset Progress
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
                className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
