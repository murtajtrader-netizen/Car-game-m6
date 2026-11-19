import { useCallback, useEffect, useRef, useState } from 'react';
import { GameplayHUD } from './components/GameplayHUD';
import {
  GarageScreen,
  LevelCompleteScreen,
  LevelFailedScreen,
  LevelSelectScreen,
  LoadingScreen,
  MainMenu,
  PauseMenu,
  SettingsScreen,
  VehicleSelectScreen,
} from './components/Menus';
import { SoundEngine } from './game/audio';
import { GameEngine } from './game/engine';
import { getLevelDef, LEVELS } from './game/levels';
import {
  applyLevelCompletion,
  createInitialSaveData,
  loadSaveData,
  persistSaveData,
  upgradeVehicleStat,
} from './game/storage';
import {
  GameSettings,
  HudSnapshot,
  InputState,
  LevelResult,
  SaveData,
  ScreenId,
  UpgradeKey,
  VehicleId,
} from './game/types';
import { getVehicleSpec } from './game/vehicles';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  nitro: 100,
  isBoosting: false,
  coinsCollected: 0,
  totalCoins: 20,
  timeElapsed: 0,
  timeRemaining: 75,
  checkpointIndex: 0,
  totalCheckpoints: 1,
  airborneTime: 0,
  cameraMode: 'chase',
  statusBanner: null,
  progressPct: 0,
};

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<ScreenId>('loading');
  const screenRef = useRef<ScreenId>(screen);
  screenRef.current = screen;

  const [previousScreen, setPreviousScreen] = useState<ScreenId>('menu');
  const [loadingProgress, setLoadingProgress] = useState(25);
  const [activeLevelId, setActiveLevelId] = useState<number>(() => save.lastPlayedLevel);
  const [previewVehicle, setPreviewVehicle] = useState<VehicleId>(() => save.selectedVehicle);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<LevelResult | null>(null);

  // Unlock Web Audio on first user interaction
  const unlockAudio = useCallback(() => {
    soundRef.current?.unlock();
  }, []);

  // Mount persistent Three.js WebGL Engine exactly once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const sound = new SoundEngine(saveRef.current.settings);
    soundRef.current = sound;

    setLoadingProgress(65);

    const engine = new GameEngine(host, sound, saveRef.current.settings, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onLevelComplete: (rawResult) => {
        const prevBest = saveRef.current.levelRecords[rawResult.levelId]?.bestTime ?? null;
        const isNewBest = prevBest === null || rawResult.timeElapsed < prevBest;
        const enriched: LevelResult = { ...rawResult, isNewBest };
        setLastResult(enriched);
        setSave((prev) => applyLevelCompletion(prev, enriched, LEVELS.length));
        setScreen('complete');
      },
      onLevelFailed: (rawResult) => {
        setLastResult(rawResult);
        if (rawResult.totalEarned > 0) {
          setSave((prev) => {
            const next = { ...prev, coins: prev.coins + rawResult.totalEarned };
            persistSaveData(next);
            return next;
          });
        }
        setScreen('failed');
      },
      onReady: () => {
        setLoadingProgress(100);
        window.setTimeout(() => {
          setScreen((curr) => (curr === 'loading' ? 'menu' : curr));
        }, 280);
      },
    });

    engineRef.current = engine;

    // Sync saved vehicle & color immediately
    const initialSave = saveRef.current;
    engine.setVehicle(
      initialSave.selectedVehicle,
      initialSave.vehicleColors[initialSave.selectedVehicle],
      initialSave.upgrades[initialSave.selectedVehicle]
    );
    engine.loadLevel(initialSave.lastPlayedLevel);
    engine.setMode('showroom');

    return () => {
      engine.dispose();
      sound.dispose();
      engineRef.current = null;
      soundRef.current = null;
    };
  }, []);

  // Desktop keyboard controls + Pause shortcut
  useEffect(() => {
    const downKeys = new Set<string>();

    const syncKeys = () => {
      const engine = engineRef.current;
      if (!engine || screenRef.current !== 'playing') return;
      engine.setInput({
        left: downKeys.has('ArrowLeft') || downKeys.has('KeyA'),
        right: downKeys.has('ArrowRight') || downKeys.has('KeyD'),
        gas: downKeys.has('ArrowUp') || downKeys.has('KeyW'),
        brake: downKeys.has('ArrowDown') || downKeys.has('KeyS'),
        nitro:
          downKeys.has('ShiftLeft') ||
          downKeys.has('ShiftRight') ||
          downKeys.has('Space') ||
          downKeys.has('KeyN'),
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      soundRef.current?.unlock();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      downKeys.add(e.code);

      if (screenRef.current === 'playing') {
        if (e.code === 'KeyC') {
          engineRef.current?.cycleCameraMode();
          soundRef.current?.playUiClick();
          return;
        }
        if (e.code === 'KeyR') {
          engineRef.current?.recoverToCheckpoint();
          return;
        }
        if (e.code === 'Escape' || e.code === 'KeyP') {
          engineRef.current?.setMode('paused');
          setScreen('paused');
          return;
        }
        syncKeys();
      } else if (screenRef.current === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        engineRef.current?.setMode('playing');
        setScreen('playing');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      downKeys.delete(e.code);
      syncKeys();
    };

    const onBlur = () => {
      downKeys.clear();
      engineRef.current?.clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const startLevel = useCallback(
    (levelId: number) => {
      unlockAudio();
      soundRef.current?.playUiClick();
      const clamped = Math.max(1, Math.min(LEVELS.length, levelId));
      setActiveLevelId(clamped);
      setSave((prev) => {
        const next = { ...prev, lastPlayedLevel: clamped };
        persistSaveData(next);
        return next;
      });
      const engine = engineRef.current;
      if (engine) {
        const s = saveRef.current;
        engine.setVehicle(s.selectedVehicle, s.vehicleColors[s.selectedVehicle], s.upgrades[s.selectedVehicle]);
        engine.loadLevel(clamped);
        engine.setMode('playing');
      }
      setScreen('playing');
    },
    [unlockAudio]
  );

  const navigateTo = useCallback(
    (next: ScreenId) => {
      unlockAudio();
      soundRef.current?.playUiClick();
      setPreviousScreen(screenRef.current);

      if (next === 'vehicles') {
        setPreviewVehicle(saveRef.current.selectedVehicle);
      }

      if (next === 'menu' || next === 'vehicles' || next === 'garage' || next === 'levels') {
        const engine = engineRef.current;
        if (engine) {
          const s = saveRef.current;
          engine.setVehicle(s.selectedVehicle, s.vehicleColors[s.selectedVehicle], s.upgrades[s.selectedVehicle]);
          engine.setMode('showroom');
        }
      }
      setScreen(next);
    },
    [unlockAudio]
  );

  const handleInputChange = useCallback(
    (partial: Partial<InputState>) => {
      unlockAudio();
      engineRef.current?.setInput(partial);
    },
    [unlockAudio]
  );

  const handlePreviewVehicle = useCallback(
    (vehicleId: VehicleId) => {
      unlockAudio();
      soundRef.current?.playUiClick();
      setPreviewVehicle(vehicleId);
      const s = saveRef.current;
      engineRef.current?.setVehicle(
        vehicleId,
        s.vehicleColors[vehicleId],
        s.upgrades[vehicleId]
      );
    },
    [unlockAudio]
  );

  const handleSelectOrBuyVehicle = useCallback(
    (vehicleId: VehicleId) => {
      unlockAudio();
      const spec = getVehicleSpec(vehicleId);
      setSave((prev) => {
        const owned = prev.ownedVehicles.includes(vehicleId);
        if (!owned) {
          if (prev.coins < spec.price) return prev;
          const next: SaveData = {
            ...prev,
            coins: prev.coins - spec.price,
            ownedVehicles: [...prev.ownedVehicles, vehicleId],
            selectedVehicle: vehicleId,
          };
          persistSaveData(next);
          engineRef.current?.setVehicle(vehicleId, next.vehicleColors[vehicleId], next.upgrades[vehicleId]);
          soundRef.current?.playCheckpoint();
          return next;
        }
        const next: SaveData = { ...prev, selectedVehicle: vehicleId };
        persistSaveData(next);
        engineRef.current?.setVehicle(vehicleId, next.vehicleColors[vehicleId], next.upgrades[vehicleId]);
        soundRef.current?.playUiClick();
        return next;
      });
    },
    [unlockAudio]
  );

  const handleSelectColor = useCallback(
    (hex: string, price: number) => {
      unlockAudio();
      setSave((prev) => {
        if (price > 0 && prev.coins < price) return prev;
        const ownedColors = prev.ownedColors.includes(hex)
          ? prev.ownedColors
          : [...prev.ownedColors, hex];
        const next: SaveData = {
          ...prev,
          coins: prev.coins - price,
          ownedColors,
          vehicleColors: {
            ...prev.vehicleColors,
            [prev.selectedVehicle]: hex,
          },
        };
        persistSaveData(next);
        engineRef.current?.updateVehiclePaint(hex);
        soundRef.current?.playUiClick();
        return next;
      });
    },
    [unlockAudio]
  );

  const handleUpgrade = useCallback(
    (stat: UpgradeKey) => {
      unlockAudio();
      setSave((prev) => {
        const next = upgradeVehicleStat(prev, prev.selectedVehicle, stat);
        if (!next) return prev;
        engineRef.current?.setVehicle(
          next.selectedVehicle,
          next.vehicleColors[next.selectedVehicle],
          next.upgrades[next.selectedVehicle]
        );
        soundRef.current?.playCheckpoint();
        return next;
      });
    },
    [unlockAudio]
  );

  const handleSettingsChange = useCallback(
    (nextSettings: GameSettings) => {
      unlockAudio();
      setSave((prev) => {
        const next: SaveData = { ...prev, settings: nextSettings };
        persistSaveData(next);
        return next;
      });
      soundRef.current?.updateSettings(nextSettings);
      engineRef.current?.updateSettings(nextSettings);
    },
    [unlockAudio]
  );

  const handleResetProgress = useCallback(() => {
    const fresh = createInitialSaveData();
    persistSaveData(fresh);
    setSave(fresh);
    setActiveLevelId(1);
    setPreviewVehicle(fresh.selectedVehicle);
    engineRef.current?.setVehicle(
      fresh.selectedVehicle,
      fresh.vehicleColors[fresh.selectedVehicle],
      fresh.upgrades[fresh.selectedVehicle]
    );
    engineRef.current?.loadLevel(1);
    engineRef.current?.setMode('showroom');
    soundRef.current?.updateSettings(fresh.settings);
    engineRef.current?.updateSettings(fresh.settings);
    setScreen('menu');
  }, []);

  const currentLevel = getLevelDef(activeLevelId);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#0B1220]"
      onPointerDown={unlockAudio}
    >
      {/* Persistent Dedicated WebGL Canvas Container */}
      <div ref={canvasHostRef} className="fixed inset-0 z-0" />

      {/* Screen Overlays */}
      {screen === 'loading' && <LoadingScreen progress={loadingProgress} />}

      {screen === 'menu' && (
        <MainMenu
          save={save}
          onPlay={() => startLevel(save.lastPlayedLevel)}
          onNavigate={navigateTo}
        />
      )}

      {screen === 'levels' && (
        <LevelSelectScreen
          save={save}
          onSelectLevel={(id) => startLevel(id)}
          onBack={() => navigateTo('menu')}
        />
      )}

      {screen === 'vehicles' && (
        <VehicleSelectScreen
          save={save}
          previewVehicle={previewVehicle}
          onPreviewVehicle={handlePreviewVehicle}
          onSelectOrBuy={handleSelectOrBuyVehicle}
          onOpenGarage={() => navigateTo('garage')}
          onBack={() => navigateTo('menu')}
        />
      )}

      {screen === 'garage' && (
        <GarageScreen
          save={save}
          onSelectColor={handleSelectColor}
          onUpgrade={handleUpgrade}
          onOpenVehicles={() => navigateTo('vehicles')}
          onBack={() => navigateTo('menu')}
        />
      )}

      {screen === 'playing' && (
        <GameplayHUD
          level={currentLevel}
          hud={hud}
          onInputChange={handleInputChange}
          onCycleCamera={() => {
            soundRef.current?.playUiClick();
            engineRef.current?.cycleCameraMode();
          }}
          onRecover={() => engineRef.current?.recoverToCheckpoint()}
          onPause={() => {
            soundRef.current?.playUiClick();
            engineRef.current?.setMode('paused');
            setScreen('paused');
          }}
        />
      )}

      {screen === 'paused' && (
        <PauseMenu
          levelId={currentLevel.id}
          levelName={currentLevel.name}
          onResume={() => {
            soundRef.current?.playUiClick();
            engineRef.current?.setMode('playing');
            setScreen('playing');
          }}
          onRecover={() => {
            engineRef.current?.recoverToCheckpoint();
            engineRef.current?.setMode('playing');
            setScreen('playing');
          }}
          onRestart={() => {
            soundRef.current?.playUiClick();
            engineRef.current?.restartLevel();
            setScreen('playing');
          }}
          onSettings={() => {
            setPreviousScreen('paused');
            setScreen('settings');
          }}
          onExit={() => navigateTo('menu')}
        />
      )}

      {screen === 'complete' && lastResult && (
        <LevelCompleteScreen
          result={lastResult}
          levelName={currentLevel.name}
          hasNextLevel={lastResult.levelId < LEVELS.length}
          onNextLevel={() => startLevel(lastResult.levelId + 1)}
          onReplay={() => startLevel(lastResult.levelId)}
          onGarage={() => navigateTo('garage')}
          onMenu={() => navigateTo('menu')}
        />
      )}

      {screen === 'failed' && lastResult && (
        <LevelFailedScreen
          result={lastResult}
          levelName={currentLevel.name}
          onRetry={() => startLevel(lastResult.levelId)}
          onGarage={() => navigateTo('garage')}
          onMenu={() => navigateTo('menu')}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={save.settings}
          onChange={handleSettingsChange}
          onResetProgress={handleResetProgress}
          onBack={() => {
            soundRef.current?.playUiClick();
            setScreen(previousScreen === 'paused' ? 'paused' : 'menu');
          }}
        />
      )}
    </div>
  );
}
