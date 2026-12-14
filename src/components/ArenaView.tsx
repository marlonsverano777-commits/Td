import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Camera,
  Crosshair,
  Droplets,
  Home,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PET_MAP, TRAIT_MAP, UNIT_MAP } from '../data/roster';
import { computeMatchNectarReward, computeTowerPlacementCost } from '../game/rules';
import { MatchConfig, ThreeArenaEngine } from '../game/three/ThreeArenaEngine';
import { soundEngine } from '../audio/soundEngine';
import { AdminSettings, CameraMode, HudSnapshot, UnitCategory } from '../types/game';
import { UnitSpriteIcon } from './UnitSpriteIcon';

interface Props {
  config: MatchConfig;
  cameraMode: CameraMode;
  onChangeCamera: (c: CameraMode) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  muted: boolean;
  onToggleMute: () => void;
  adminSettingsRef: React.RefObject<AdminSettings>;
  onMatchFinish: (won: boolean, nectarReward: number) => void;
  onExitHub: () => void;
  onRegisterEngine: (engine: ThreeArenaEngine | null) => void;
}

function catBorder(cat: UnitCategory): string {
  if (cat === 'farm') return 'border-[#F59E0B]';
  if (cat === 'summoner') return 'border-[#7C3AED]';
  return 'border-[#10B981]';
}

function catRoleBadge(cat: UnitCategory): { short: string; full: string; cls: string } {
  if (cat === 'farm') {
    return { short: 'FARM', full: 'FARM', cls: 'bg-amber-100 text-amber-800 border-amber-300' };
  }
  if (cat === 'summoner') {
    return { short: 'SUM', full: 'SUMMONER', cls: 'bg-purple-100 text-purple-800 border-purple-300' };
  }
  return { short: 'DEF', full: 'DEFENDER', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
}

function formatMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const ArenaView: React.FC<Props> = ({
  config,
  cameraMode,
  onChangeCamera,
  isFullscreen,
  onToggleFullscreen,
  muted,
  onToggleMute,
  adminSettingsRef,
  onMatchFinish,
  onExitHub,
  onRegisterEngine,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ThreeArenaEngine | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(
    config.p1Deck[0] ?? null
  );
  const [draggingUnitId, setDraggingUnitId] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    p1Hp: 1000,
    p1MaxHp: 1000,
    p2Hp: 1000,
    p2MaxHp: 1000,
    p1Dew: 120,
    p2Dew: 120,
    matchTime: 0,
    phase: 'sprout',
    passiveDewPerSec: 6,
    activeP1Bugs: 0,
    activeP2Bugs: 0,
    cooldownsP1: {},
    cooldownsP2: {},
    p1TowerCounts: { total: 0, farm: 0, summoner: 0, plant: 0 },
    p2TowerCounts: { total: 0, farm: 0, summoner: 0, plant: 0 },
    maxSummonerCap: 5,
    nextSummonerUnlockInSec: 60,
    p1UnitCounts: {},
    p2UnitCounts: {},
    inspectedTower: null,
    winner: null,
    p1DamageDealt: 0,
    p1BugsSummoned: 0,
    p1DewEarned: 0,
  });

  const finishedRef = useRef(false);
  const [matchKey, setMatchKey] = useState(0);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 1600);
  };

  useEffect(() => {
    const mount = mountRef.current;
    const overlay = overlayRef.current;
    if (!mount || !overlay) return;

    finishedRef.current = false;
    setPaused(false);

    const eng = new ThreeArenaEngine(
      mount,
      overlay,
      config,
      cameraMode,
      () => adminSettingsRef.current,
      (snap) => setHud(snap),
      (winner) => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        const won = winner === 1;
        if (won) soundEngine.playVictory();
        else soundEngine.playDefeat();
        const reward = computeMatchNectarReward(won, config.mode, config.difficulty);
        onMatchFinish(won, reward);
      }
    );
    engineRef.current = eng;
    onRegisterEngine(eng);

    const onResize = () => eng.resize();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      eng.dispose();
      engineRef.current = null;
      onRegisterEngine(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, matchKey]);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (!draggingUnitId) return;
    const onMove = (e: PointerEvent) => {
      const origin = dragOriginRef.current;
      const dist = origin ? Math.hypot(e.clientX - origin.x, e.clientY - origin.y) : 0;
      if (dist > 14 && e.clientY < window.innerHeight - 66) {
        engineRef.current?.previewPlacement(draggingUnitId, e.clientX, e.clientY);
      } else {
        engineRef.current?.clearPreview();
      }
    };
    const onUp = (e: PointerEvent) => {
      const origin = dragOriginRef.current;
      const dist = origin ? Math.hypot(e.clientX - origin.x, e.clientY - origin.y) : 0;
      if (dist > 14 && e.clientY < window.innerHeight - 66) {
        const res = engineRef.current?.tryPlaceAtScreenPoint(
          1,
          draggingUnitId,
          e.clientX,
          e.clientY
        );
        if (res && !res.ok && res.reason) {
          showToast(res.reason);
        }
      }
      dragOriginRef.current = null;
      engineRef.current?.clearPreview();
      setDraggingUnitId(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingUnitId]);

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingUnitId || !selectedUnitId) return;
    engineRef.current?.previewPlacement(selectedUnitId, e.clientX, e.clientY);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (paused || hud.winner) return;
    const res = engineRef.current?.handleTapAtScreenPoint(
      e.clientX,
      e.clientY,
      selectedUnitId
    );
    if (res?.action === 'blocked' && res.message) {
      showToast(res.message);
    }
  };

  const togglePause = () => setPaused((p) => !p);
  const insp = hud.inspectedTower;
  const inspUnit = insp ? UNIT_MAP[insp.unitId] : null;
  const winW = typeof window !== 'undefined' ? window.innerWidth : 900;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 450;
  const activeTrait = config.p1TraitId ? TRAIT_MAP[config.p1TraitId] : null;
  const activePet = PET_MAP[config.p1PetId];
  const matchReward = hud.winner
    ? computeMatchNectarReward(hud.winner === 1, config.mode, config.difficulty)
    : 0;

  return (
    <div className="w-dvw h-dvh overflow-hidden relative bg-[#EDF6E5] text-[#0F172A]">
      <div
        ref={mountRef}
        onPointerMove={handleCanvasPointerMove}
        onPointerLeave={() => engineRef.current?.clearPreview()}
        onPointerDown={handleCanvasPointerDown}
        className="absolute inset-0 z-0 cursor-crosshair"
      />
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 z-10"
        aria-hidden="true"
      />

      {/* Slim Top Perimeter HUD (38px) */}
      <header className="relative z-20 h-[38px] mx-2 mt-1.5 px-2 rounded-xl bento-card flex items-center justify-between gap-1 overflow-hidden">
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10px] font-extrabold text-emerald-700 whitespace-nowrap">YOU</span>
          <div className="w-10 sm:w-16 lg:w-24 h-2.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300">
            <div
              className="h-full bg-emerald-500 transition-all duration-150"
              style={{ width: `${Math.max(0, (hud.p1Hp / hud.p1MaxHp) * 100)}%` }}
            />
          </div>
          <span className="font-mono-num text-[11px] font-extrabold text-[#0F172A] whitespace-nowrap">
            {hud.p1Hp}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="px-1.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[10px] font-mono-num font-bold text-[#0F172A] whitespace-nowrap">
            {formatMMSS(hud.matchTime)} · +{hud.passiveDewPerSec}/s
          </div>

          <div className="px-1.5 py-0.5 rounded-lg bg-sky-50 border border-sky-200 flex items-center gap-0.5 whitespace-nowrap">
            <Droplets className="w-3 h-3 text-sky-600 shrink-0" />
            <span className="font-mono-num text-[11px] font-extrabold text-sky-900">
              {hud.p1Dew}
            </span>
          </div>

          <div
            className="px-1.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] font-mono-num font-extrabold text-emerald-800 whitespace-nowrap"
            title="Defenders placed / max 15"
          >
            DEF {hud.p1TowerCounts.plant}/15
          </div>

          <div
            className="px-1.5 py-0.5 rounded-lg bg-purple-50 border border-purple-200 text-[10px] font-mono-num font-extrabold text-purple-800 whitespace-nowrap"
            title={`Summoners placed / max ${hud.maxSummonerCap} (+1 every ${hud.matchTime >= 300 ? '30s' : '1m'})`}
          >
            SUM {hud.p1TowerCounts.summoner}/{hud.maxSummonerCap}{' '}
            <span className="text-[9px] text-purple-600 font-bold">
              +{hud.nextSummonerUnlockInSec}s
            </span>
          </div>

          <div
            className="hidden md:block px-1.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] font-mono-num font-extrabold text-amber-800 whitespace-nowrap"
            title="Farms placed / max 2"
          >
            FRM {hud.p1TowerCounts.farm}/2
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="flex items-center gap-1 shrink-0">
            <span className="font-mono-num text-[11px] font-extrabold text-[#0F172A] whitespace-nowrap">
              {hud.p2Hp}
            </span>
            <div className="w-10 sm:w-16 lg:w-24 h-2.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300">
              <div
                className="h-full bg-rose-500 transition-all duration-150"
                style={{ width: `${Math.max(0, (hud.p2Hp / hud.p2MaxHp) * 100)}%` }}
              />
            </div>
            <span className="text-[10px] font-extrabold text-rose-600 whitespace-nowrap">FOE</span>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiTap();
              onChangeCamera(cameraMode === 'top_2d' ? 'angled_25d' : 'top_2d');
            }}
            aria-label="Toggle 3D Camera"
            className="h-[28px] px-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[10px] font-bold text-sky-900 flex items-center gap-1 active:scale-95 whitespace-nowrap"
          >
            <Camera className="w-3 h-3" />
            <span className="hidden md:inline">
              {cameraMode === 'top_2d' ? '2D-Top' : '2.5D'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label="Toggle Audio"
            className="h-[28px] w-[28px] rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center active:scale-95"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-500" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="h-[28px] w-[28px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center active:scale-95"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={togglePause}
            aria-label={paused ? 'Resume' : 'Pause'}
            className="h-[28px] w-[28px] rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center active:scale-95"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onExitHub}
            aria-label="Exit to Hub"
            className="h-[28px] w-[28px] rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center active:scale-95"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {toast && (
        <div className="pointer-events-none fixed top-12 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold shadow">
          {toast}
        </div>
      )}

      {/* Floating Compact Unit Inspector */}
      {insp && inspUnit && !hud.winner && (
        <div
          className="fixed z-30 w-[236px] bento-card rounded-2xl p-2.5 space-y-2 shadow-xl"
          style={{
            left: `${Math.max(
              124,
              Math.min(
                winW - 124,
                insp.screenX < winW * 0.5 ? insp.screenX + 146 : insp.screenX - 146
              )
            )}px`,
            top: `${Math.max(46, Math.min(winH - 248, insp.screenY - 85))}px`,
            transform: 'translate(-50%, 0)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-[#0F172A] truncate">
                  {inspUnit.name}
                </span>
                <span
                  className={`px-1.5 py-0.2 rounded border text-[8px] font-extrabold shrink-0 ${
                    catRoleBadge(inspUnit.category).cls
                  }`}
                >
                  {catRoleBadge(inspUnit.category).full}
                </span>
              </div>
              <div className="text-[10px] font-bold text-amber-600">
                Tier Lv.{insp.level}/5 {insp.isFertile ? '· Fertile +15%' : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.clearInspection()}
              aria-label="Close Inspector"
              className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1 text-[10px] font-mono-num font-bold text-[#0F172A] flex items-center justify-between">
            <span>{insp.currentStatLabel}</span>
            {insp.nextStatLabel && (
              <span className="text-emerald-600">→ {insp.nextStatLabel}</span>
            )}
          </div>

          {inspUnit.category === 'plant' && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiTap();
                engineRef.current?.cycleSelectedTowerPriority();
              }}
              className="w-full min-h-[34px] px-2 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[10px] font-extrabold text-sky-900 flex items-center justify-between active:scale-95"
            >
              <span className="flex items-center gap-1">
                <Crosshair className="w-3 h-3" />
                Target Priority
              </span>
              <span className="font-mono-num">{insp.priority}</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={insp.upgradeCost === null || hud.p1Dew < insp.upgradeCost}
              onClick={() => engineRef.current?.upgradeSelectedTower()}
              className="min-h-[44px] px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold flex items-center justify-center gap-1 disabled:opacity-40 active:scale-95"
            >
              <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {insp.upgradeCost === null ? 'MAX LV' : `UP -${insp.upgradeCost}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.sellSelectedTower()}
              className="min-h-[44px] px-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[10px] font-extrabold flex items-center justify-center gap-1 active:scale-95"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>SELL +{insp.sellRefund}</span>
            </button>
          </div>
        </div>
      )}

      {/* Slim Bottom 6-Card Deck Dock (58px, no rarity timer lock) */}
      <footer className="fixed bottom-1.5 left-1/2 -translate-x-1/2 z-20 w-[96vw] max-w-3xl h-[58px] px-2 rounded-2xl bento-card grid grid-cols-6 gap-1.5 items-center">
        {config.p1Deck.slice(0, 6).map((uid) => {
          const unit = UNIT_MAP[uid];
          if (!unit) return null;
          const copies = hud.p1UnitCounts[uid] || 0;
          const cost = computeTowerPlacementCost(unit.cost, copies);
          const cd = hud.cooldownsP1[uid] || 0;
          const canAfford = hud.p1Dew >= cost;
          const isSelected = selectedUnitId === uid;

          return (
            <button
              key={uid}
              type="button"
              onPointerDown={(e) => {
                setSelectedUnitId(uid);
                if (cd <= 0 && canAfford) {
                  dragOriginRef.current = { x: e.clientX, y: e.clientY };
                  setDraggingUnitId(uid);
                }
              }}
              onClick={() => {
                soundEngine.playUiTap();
                setSelectedUnitId(uid);
              }}
              className={`relative h-[48px] rounded-xl border-2 px-1.5 flex items-center gap-1.5 text-left transition-transform active:scale-95 ${catBorder(
                unit.category
              )} ${
                isSelected ? 'bg-emerald-50 ring-2 ring-sky-500/50' : 'bg-white'
              } ${!canAfford ? 'opacity-65' : ''}`}
            >
              <UnitSpriteIcon unit={unit} size={26} />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-extrabold text-[#0F172A] truncate leading-tight">
                  {unit.name}
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono-num font-bold gap-1">
                  <span className={canAfford ? 'text-sky-700' : 'text-rose-600'}>{cost}</span>
                  <span
                    className={`px-1 rounded border text-[8px] font-extrabold ${
                      catRoleBadge(unit.category).cls
                    }`}
                  >
                    {catRoleBadge(unit.category).short}
                  </span>
                  {copies > 0 && <span className="text-slate-400">x{copies}</span>}
                </div>
              </div>

              {cd > 0.05 && (
                <div className="absolute inset-0 rounded-xl bg-slate-900/65 text-white text-[11px] font-mono-num font-extrabold flex items-center justify-center">
                  {cd.toFixed(1)}s
                </div>
              )}
            </button>
          );
        })}
      </footer>

      {/* Pause Overlay */}
      {paused && !hud.winner && (
        <div className="fixed inset-0 z-40 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bento-card rounded-2xl p-5 max-w-xs w-full text-center space-y-3">
            <h2 className="text-lg font-extrabold text-[#0F172A]">Match Paused</h2>
            <div className="text-[11px] text-slate-600 space-y-0.5">
              <div>
                Pet: <span className="font-bold text-[#0F172A]">{activePet?.name || 'None'}</span>
              </div>
              <div>
                Trait:{' '}
                <span className="font-bold text-violet-700">
                  {activeTrait ? `${activeTrait.name} (${config.p1TraitStar || 1}★)` : 'None'}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="min-h-[44px] rounded-xl bg-emerald-600 text-white font-extrabold text-xs active:scale-95"
              >
                Resume Duel
              </button>
              <button
                type="button"
                onClick={onExitHub}
                className="min-h-[44px] rounded-xl bg-slate-100 text-slate-800 font-bold text-xs active:scale-95"
              >
                Return to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {hud.winner && (
        <div className="fixed inset-0 z-40 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bento-card rounded-2xl p-5 max-w-sm w-full text-center space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">
              <Trophy className="w-4 h-4 text-amber-600" />
              <span>{hud.winner === 1 ? 'VICTORY!' : 'DEFEAT'}</span>
            </div>
            <h2 className="text-xl font-extrabold text-[#0F172A]">
              {hud.winner === 1 ? 'Mother Tree Defended!' : 'Your Mother Tree Fell!'}
            </h2>
            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <div>
                <div className="text-[10px] text-slate-500 font-bold">Damage</div>
                <div className="font-mono-num text-xs font-extrabold">{hud.p1DamageDealt}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-bold">Bugs Sent</div>
                <div className="font-mono-num text-xs font-extrabold">{hud.p1BugsSummoned}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-bold">Nectar</div>
                <div className="font-mono-num text-xs font-extrabold text-amber-600">
                  +{matchReward.toLocaleString()}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMatchKey((k) => k + 1)}
                className="min-h-[44px] rounded-xl bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Play Again
              </button>
              <button
                type="button"
                onClick={onExitHub}
                className="min-h-[44px] rounded-xl bg-[#0F172A] text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Home className="w-3.5 h-3.5" />
                Main Hub
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
