import React, { useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flame,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { HudSnapshot, InputState, LevelDef } from '../game/types';

interface GameplayHUDProps {
  level: LevelDef;
  hud: HudSnapshot;
  onInputChange: (partial: Partial<InputState>) => void;
  onCycleCamera: () => void;
  onRecover: () => void;
  onPause: () => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

interface TouchHoldButtonProps {
  label: string;
  ariaLabel: string;
  active: boolean;
  onPressChange: (pressed: boolean) => void;
  className: string;
  children: React.ReactNode;
}

const TouchHoldButton: React.FC<TouchHoldButtonProps> = ({
  ariaLabel,
  active,
  onPressChange,
  className,
  children,
}) => {
  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    onPressChange(true);
  };

  const handleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onPressChange(false);
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={() => onPressChange(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-none select-none flex flex-col items-center justify-center transition-transform duration-75 cursor-pointer ${
        active ? 'scale-95' : 'scale-100'
      } ${className}`}
    >
      {children}
    </button>
  );
};

export const GameplayHUD: React.FC<GameplayHUDProps> = ({
  level,
  hud,
  onInputChange,
  onCycleCamera,
  onRecover,
  onPause,
}) => {
  const [pressed, setPressed] = useState<InputState>({
    left: false,
    right: false,
    gas: false,
    brake: false,
    nitro: false,
  });

  const bindControl = (key: keyof InputState) => (isDown: boolean) => {
    setPressed((prev) => (prev[key] === isDown ? prev : { ...prev, [key]: isDown }));
    onInputChange({ [key]: isDown });
  };

  const lowTime = hud.timeRemaining <= 12;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR: Camera, Level, Timer, Coins, Pause */}
      <div className="flex items-start justify-between gap-2 w-full">
        {/* Top Left: Camera Rotation + Recover + Level Info */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onCycleCamera}
            title="Switch Camera (C)"
            className="h-11 px-3 rounded-lg bg-[#0B1220]/85 border border-white/15 text-slate-100 hover:bg-[#162238] active:scale-95 transition-transform flex items-center gap-2 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="font-display text-xs tracking-wide uppercase hidden sm:inline whitespace-nowrap">
              {hud.cameraMode}
            </span>
          </button>

          <button
            type="button"
            onClick={onRecover}
            title="Recover to Checkpoint (R)"
            className="h-11 w-11 rounded-lg bg-[#0B1220]/85 border border-white/15 text-slate-100 hover:bg-[#162238] active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-amber-400" />
          </button>

          <div className="hidden md:flex flex-col justify-center h-11 px-3.5 rounded-lg bg-[#0B1220]/85 border border-white/15">
            <div className="flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
              <span className="font-display font-bold text-white">LVL {level.id}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-medium text-slate-200">{level.name}</span>
            </div>
            <div className="w-32 h-1 bg-slate-700/80 rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-amber-400 transition-all duration-150"
                style={{ width: `${Math.round(hud.progressPct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Top Center: Timer & Coin Counter */}
        <div className="flex items-center gap-3 sm:gap-5 px-4 h-11 rounded-lg bg-[#0B1220]/88 border border-white/15">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase hidden sm:inline">
              Lvl {level.id}
            </span>
            <span className="text-slate-600 hidden sm:inline">·</span>
            <span
              className={`font-display text-lg sm:text-xl font-bold tabular-nums tracking-wide ${
                lowTime ? 'text-red-400' : 'text-white'
              }`}
            >
              {formatTimer(hud.timeRemaining)}
            </span>
          </div>

          <div className="w-px h-5 bg-white/15" />

          <div className="flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-display text-base sm:text-lg font-bold text-amber-300 tabular-nums">
              {hud.coinsCollected}
              <span className="text-slate-400 text-xs font-normal">/{hud.totalCoins}</span>
            </span>
          </div>
        </div>

        {/* Top Right: Pause Button */}
        <div className="pointer-events-auto">
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause Game"
            className="h-11 w-11 sm:w-auto sm:px-3.5 rounded-lg bg-[#0B1220]/85 border border-white/15 text-white hover:bg-[#162238] active:scale-95 transition-transform flex items-center justify-center gap-2 cursor-pointer"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden sm:inline text-xs font-semibold">Pause</span>
          </button>
        </div>
      </div>

      {/* TRANSIENT EVENT BANNER (Upper Center, Never Obstructs Truck) */}
      <div className="flex flex-col items-center justify-start flex-1 pt-4">
        {hud.statusBanner && (
          <div className="px-4 py-1.5 rounded-md bg-[#0B1220]/88 border border-amber-400/40 font-display text-sm sm:text-base font-bold tracking-wide text-amber-300 uppercase">
            {hud.statusBanner}
          </div>
        )}
        {!hud.statusBanner && hud.airborneTime > 0.45 && (
          <div className="px-3.5 py-1 rounded-md bg-[#0B1220]/85 border border-sky-400/40 font-display text-sm font-bold text-sky-300 tabular-nums">
            AIR TIME {hud.airborneTime.toFixed(1)}s
          </div>
        )}
      </div>

      {/* BOTTOM CONTROLS: Left Steering | Center Speed & Nitro Gauge | Right Nitro, Brake, Gas */}
      <div className="flex items-end justify-between gap-2 w-full pb-1 sm:pb-2">
        {/* BOTTOM LEFT: Steering Left & Right */}
        <div className="flex items-center gap-2.5 sm:gap-3 pointer-events-auto">
          <TouchHoldButton
            label="Left"
            ariaLabel="Steer Left"
            active={pressed.left}
            onPressChange={bindControl('left')}
            className={`w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] rounded-xl border-2 ${
              pressed.left
                ? 'bg-amber-500/90 border-amber-200 text-slate-950'
                : 'bg-[#0B1220]/82 border-white/20 text-white hover:border-white/40'
            }`}
          >
            <ChevronLeft className="w-9 h-9 sm:w-11 sm:h-11 stroke-[2.6]" />
          </TouchHoldButton>

          <TouchHoldButton
            label="Right"
            ariaLabel="Steer Right"
            active={pressed.right}
            onPressChange={bindControl('right')}
            className={`w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] rounded-xl border-2 ${
              pressed.right
                ? 'bg-amber-500/90 border-amber-200 text-slate-950'
                : 'bg-[#0B1220]/82 border-white/20 text-white hover:border-white/40'
            }`}
          >
            <ChevronRight className="w-9 h-9 sm:w-11 sm:h-11 stroke-[2.6]" />
          </TouchHoldButton>
        </div>

        {/* BOTTOM CENTER: Compact Speedometer & Nitro Meter + Desktop Hint */}
        <div className="hidden sm:flex flex-col items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1220]/85 border border-white/15 min-w-[176px]">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-bold text-white tabular-nums leading-none">
              {hud.speedKmh}
            </span>
            <span className="font-display text-xs font-semibold text-slate-400">KM/H</span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-75 ${
                hud.isBoosting ? 'bg-amber-400' : 'bg-cyan-400'
              }`}
              style={{ width: `${hud.nitro}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-400 whitespace-nowrap">
            WASD / Arrows · Shift Nitro · C Cam · R Reset
          </div>
        </div>

        {/* BOTTOM RIGHT: Nitro, Brake, Accelerator Pedals */}
        <div className="flex items-end gap-2 sm:gap-3 pointer-events-auto">
          {/* Mobile mini speed readout above brake */}
          <div className="flex flex-col items-end gap-2">
            <TouchHoldButton
              label="Nitro"
              ariaLabel="Nitro Boost"
              active={pressed.nitro}
              onPressChange={bindControl('nitro')}
              className={`w-[64px] h-[54px] sm:w-[78px] sm:h-[60px] rounded-xl border-2 relative overflow-hidden ${
                pressed.nitro || hud.isBoosting
                  ? 'bg-cyan-500/90 border-cyan-200 text-slate-950'
                  : 'bg-[#0B1220]/85 border-cyan-400/50 text-cyan-300'
              }`}
            >
              <div
                className="absolute bottom-0 left-0 right-0 bg-cyan-400/25 pointer-events-none"
                style={{ height: `${hud.nitro}%` }}
              />
              <Flame className="w-5 h-5 sm:w-6 sm:h-6 relative z-10" />
              <span className="font-display text-[10px] font-bold tracking-wider relative z-10">
                NITRO
              </span>
            </TouchHoldButton>

            <TouchHoldButton
              label="Brake"
              ariaLabel="Brake and Reverse"
              active={pressed.brake}
              onPressChange={bindControl('brake')}
              className={`w-[68px] h-[64px] sm:w-[82px] sm:h-[74px] rounded-xl border-2 ${
                pressed.brake
                  ? 'bg-red-500/90 border-red-200 text-white'
                  : 'bg-[#0B1220]/85 border-red-500/55 text-red-400'
              }`}
            >
              <span className="font-display text-xs sm:text-sm font-bold tracking-wider">BRAKE</span>
              <span className="text-[10px] opacity-75">REV</span>
            </TouchHoldButton>
          </div>

          <TouchHoldButton
            label="Gas"
            ariaLabel="Accelerate"
            active={pressed.gas}
            onPressChange={bindControl('gas')}
            className={`w-[72px] h-[112px] sm:w-[86px] sm:h-[132px] rounded-xl border-2 ${
              pressed.gas
                ? 'bg-emerald-500/90 border-emerald-200 text-slate-950'
                : 'bg-[#0B1220]/85 border-emerald-400/60 text-emerald-400'
            }`}
          >
            <div className="flex flex-col items-center gap-1">
              <div className="w-8 h-1.5 rounded-full bg-current opacity-80" />
              <div className="w-8 h-1.5 rounded-full bg-current opacity-60" />
              <div className="w-8 h-1.5 rounded-full bg-current opacity-40" />
              <span className="font-display text-xs sm:text-sm font-bold tracking-wider mt-2">
                GAS
              </span>
            </div>
          </TouchHoldButton>
        </div>
      </div>
    </div>
  );
};
