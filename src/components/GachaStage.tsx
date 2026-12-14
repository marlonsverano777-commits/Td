import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Coins, FastForward, Maximize2, Minimize2, Sparkles, Star, Wand2 } from 'lucide-react';
import { RARITY_COLORS, TRAITS, UNITS } from '../data/roster';
import { soundEngine } from '../audio/soundEngine';
import { GachaBanner, GachaPullResult, Rarity, TraitGachaPullResult } from '../types/game';
import { UnitSpriteIcon } from './UnitSpriteIcon';

interface Props {
  goldenNectar: number;
  ownedCount: number;
  ownedTraitsCount: number;
  initialBanner?: GachaBanner;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onPullUnits: (count: 1 | 10) => GachaPullResult[] | null;
  onPullTraits: (count: 1 | 10) => TraitGachaPullResult[] | null;
  onClose: () => void;
}

type StageStep = 'idle' | 'dropping' | 'charging' | 'bursting' | 'reveal';

type RevealEntry =
  | { kind: 'unit'; data: GachaPullResult }
  | { kind: 'trait'; data: TraitGachaPullResult };

const RARITY_ORDER: Rarity[] = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'];

function getHighestRarity(entries: RevealEntry[]): Rarity {
  let maxIdx = 0;
  for (const entry of entries) {
    const rarity = entry.kind === 'unit' ? entry.data.unit.rarity : entry.data.trait.rarity;
    const idx = RARITY_ORDER.indexOf(rarity);
    if (idx > maxIdx) maxIdx = idx;
  }
  return RARITY_ORDER[maxIdx];
}

export const GachaStage: React.FC<Props> = ({
  goldenNectar,
  ownedCount,
  ownedTraitsCount,
  initialBanner = 'units',
  isFullscreen,
  onToggleFullscreen,
  onPullUnits,
  onPullTraits,
  onClose,
}) => {
  const [banner, setBanner] = useState<GachaBanner>(initialBanner);
  const [step, setStep] = useState<StageStep>('idle');
  const [results, setResults] = useState<RevealEntry[]>([]);
  const [taps, setTaps] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [revealedFlags, setRevealedFlags] = useState<boolean[]>([]);
  const [hitStop, setHitStop] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const highestRarity = results.length > 0 ? getHighestRarity(results) : 'Common';
  const beamColor = RARITY_COLORS[highestRarity]?.beam || (banner === 'traits' ? '#8B5CF6' : '#10B981');

  const singleCost = banner === 'traits' ? 120 : 100;
  const multiCost = banner === 'traits' ? 1080 : 900;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    if (step !== 'bursting' && step !== 'reveal') {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const palette =
      highestRarity === 'Mythic'
        ? ['#EC4899', '#F59E0B', '#38BDF8', '#10B981', '#A855F7']
        : [beamColor, '#FDE047', '#FFFFFF', '#10B981'];

    const petals = Array.from({ length: 120 }, (_, i) => {
      const a = (i / 120) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 160 + Math.random() * 440;
      return {
        x: canvas.width / 2,
        y: canvas.height / 2,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 90,
        size: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        color: palette[i % palette.length],
        alpha: 1,
      };
    });

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      for (const p of petals) {
        p.vy += 260 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.985;
        p.rot += p.vRot * dt;
        p.alpha = Math.max(0, p.alpha - dt * 0.42);
        if (p.alpha <= 0.01) continue;
        alive++;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (alive > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, highestRarity, beamColor]);

  const startSummon = (count: 1 | 10, targetBanner: GachaBanner = banner) => {
    let entries: RevealEntry[] = [];
    if (targetBanner === 'units') {
      const pulled = onPullUnits(count);
      if (!pulled || pulled.length === 0) return;
      entries = pulled.map((data) => ({ kind: 'unit', data }));
    } else {
      const pulled = onPullTraits(count);
      if (!pulled || pulled.length === 0) return;
      entries = pulled.map((data) => ({ kind: 'trait', data }));
    }

    setResults(entries);
    setTaps(0);
    setRevealedFlags(entries.map(() => false));
    setStep('dropping');
    soundEngine.playGachaPod();
    window.setTimeout(() => {
      setStep((curr) => (curr === 'dropping' ? 'charging' : curr));
    }, 360);
  };

  const triggerBurstToReveal = (entries: RevealEntry[]) => {
    setHitStop(true);
    setStep('bursting');
    soundEngine.playGachaReveal(getHighestRarity(entries));
    window.setTimeout(() => setHitStop(false), 180);
    window.setTimeout(() => {
      setStep('reveal');
      entries.forEach((_, idx) => {
        window.setTimeout(() => {
          setRevealedFlags((prev) => prev.map((v, j) => (j === idx ? true : v)));
        }, idx * 75);
      });
    }, 620);
  };

  const handlePodTap = () => {
    if (step !== 'charging') return;
    const next = taps + 1;
    setTaps(next);
    setShaking(true);
    soundEngine.playPodTap(next);
    window.setTimeout(() => setShaking(false), 220);

    if (next >= 3) {
      triggerBurstToReveal(results);
    }
  };

  const handleSkip = () => {
    if (results.length === 0) return;
    setStep('reveal');
    setRevealedFlags(results.map(() => true));
    soundEngine.playGachaReveal(highestRarity);
  };

  const switchBanner = (next: GachaBanner) => {
    if (next === banner) return;
    soundEngine.playUiTap();
    setBanner(next);
    setStep('idle');
    setResults([]);
    setTaps(0);
  };

  return (
    <div
      className={`w-dvw h-dvh overflow-hidden bg-[#F8F7F2] text-[#0F172A] flex flex-col p-2.5 sm:p-4 gap-2 relative ${
        hitStop ? 'brightness-110' : ''
      }`}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-20"
        aria-hidden="true"
      />

      {step === 'bursting' && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div
            className="w-36 sm:w-56 h-full opacity-75 transition-transform duration-300 scale-x-125"
            style={{
              background:
                highestRarity === 'Mythic'
                  ? 'linear-gradient(180deg, rgba(236,72,153,0.15), rgba(245,158,11,0.85), rgba(56,189,248,0.15))'
                  : `linear-gradient(180deg, transparent, ${beamColor}, transparent)`,
            }}
          />
        </div>
      )}

      {/* Slim Header */}
      <header className="relative z-30 h-[44px] shrink-0 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[42px] px-3 rounded-xl bento-card text-xs font-bold text-[#0F172A] hover:bg-slate-50 flex items-center gap-1.5 active:scale-95 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Hub</span>
        </button>

        {/* Banner Switcher */}
        <div className="flex items-center p-1 rounded-xl bento-card gap-1">
          <button
            type="button"
            onClick={() => switchBanner('units')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
              banner === 'units'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Unit Pods ({ownedCount}/{UNITS.length})
          </button>
          <button
            type="button"
            onClick={() => switchBanner('traits')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              banner === 'traits'
                ? 'bg-violet-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Trait Pods ({ownedTraitsCount}/{TRAITS.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="h-[40px] px-3 rounded-xl bento-card flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-amber-500" />
            <span className="font-mono-num text-sm font-extrabold text-amber-700">
              {goldenNectar.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="w-[40px] h-[40px] rounded-xl bento-card flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Zero-Scroll Stage */}
      <main className="relative z-30 flex-1 min-h-0 flex flex-col items-center justify-center">
        {(step === 'idle' || step === 'dropping' || step === 'charging') && (
          <div className="w-full max-w-2xl flex flex-col items-center justify-center gap-3">
            <div className="text-center">
              <div className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                {banner === 'traits'
                  ? 'Botanical Trait Shrine'
                  : 'Mystic Crystal Seed Pod'}
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                {banner === 'traits'
                  ? 'Roll 15 passive battle traits · Duplicate traits level up 1★ to 5★'
                  : 'Roll 40 3D Plants, Farms & Summoners · Duplicate units power up to 5★'}
              </div>
            </div>

            <div className="relative flex flex-col items-center">
              <button
                type="button"
                onClick={handlePodTap}
                disabled={step !== 'charging'}
                aria-label="Crystal Seed Pod"
                className={`relative w-32 h-32 sm:w-40 sm:h-40 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
                  step === 'charging' ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <div
                  className={`relative w-full h-full flex items-center justify-center ${
                    shaking ? 'animate-pod-shake' : 'animate-pod-float'
                  }`}
                >
                  <div
                    className="absolute inset-2 rounded-full opacity-30"
                    style={{
                      backgroundColor:
                        taps === 0
                          ? banner === 'traits'
                            ? '#8B5CF6'
                            : '#10B981'
                          : taps === 1
                          ? '#F59E0B'
                          : beamColor,
                    }}
                  />
                  <svg viewBox="0 0 140 140" className="w-28 h-28 sm:w-36 sm:h-36 relative z-10 drop-shadow-md">
                    <ellipse cx="70" cy="122" rx="44" ry="10" fill="#CBD5E1" />
                    <path
                      d="M70 14 C98 30 112 68 98 104 C88 118 52 118 42 104 C28 68 42 30 70 14 Z"
                      fill={
                        taps === 0
                          ? banner === 'traits'
                            ? '#A78BFA'
                            : '#34D399'
                          : taps === 1
                          ? '#FBBF24'
                          : beamColor
                      }
                      stroke="#0F172A"
                      strokeWidth="3.5"
                    />
                    <path
                      d="M70 22 C84 42 86 76 70 106 C54 76 56 42 70 22 Z"
                      fill="#FFFFFF"
                      opacity="0.35"
                    />
                    {taps >= 1 && (
                      <path
                        d="M70 32 L58 55 L74 72 L60 95"
                        stroke="#FFFFFF"
                        strokeWidth="3.5"
                        fill="none"
                        strokeLinecap="round"
                      />
                    )}
                    {taps >= 2 && (
                      <path
                        d="M46 62 L68 68 L92 54 M66 72 L88 88"
                        stroke="#FEF08A"
                        strokeWidth="3.5"
                        fill="none"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                </div>
              </button>

              {step === 'charging' && (
                <div className="mt-1 flex items-center gap-2">
                  <span className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold">
                    TAP POD TO INFUSE! ({taps}/3)
                  </span>
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="min-h-[40px] px-3 rounded-xl bento-card text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1 active:scale-95"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    SKIP
                  </button>
                </div>
              )}
            </div>

            {step === 'idle' && (
              <div className="grid grid-cols-2 gap-3 w-full max-w-md pt-1">
                <button
                  type="button"
                  disabled={goldenNectar < singleCost}
                  onClick={() => startSummon(1)}
                  className="min-h-[54px] rounded-2xl bento-card px-4 py-2 flex flex-col items-center justify-center hover:border-emerald-400 disabled:opacity-45 active:scale-95 transition-transform"
                >
                  <span className="text-xs font-extrabold text-[#0F172A]">
                    {banner === 'traits' ? '1x Trait Roll' : '1x Unit Roll'}
                  </span>
                  <span className="text-[11px] font-mono-num font-bold text-amber-600">
                    {singleCost.toLocaleString()} Golden Nectar
                  </span>
                </button>
                <button
                  type="button"
                  disabled={goldenNectar < multiCost}
                  onClick={() => startSummon(10)}
                  className={`min-h-[54px] rounded-2xl text-white px-4 py-2 flex flex-col items-center justify-center shadow-md disabled:opacity-45 active:scale-95 transition-transform ${
                    banner === 'traits'
                      ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600'
                      : 'bg-gradient-to-r from-amber-500 to-emerald-600'
                  }`}
                >
                  <span className="text-xs font-extrabold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    {banner === 'traits' ? '10x Trait Surge' : '10x Multi-Summon'}
                  </span>
                  <span className="text-[11px] font-mono-num font-bold text-amber-100">
                    {multiCost.toLocaleString()} Nectar · Rare+ Pity
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {step === 'bursting' && (
          <div className="text-center space-y-2">
            <div
              className="text-2xl sm:text-4xl font-extrabold tracking-tight"
              style={{ color: RARITY_COLORS[highestRarity]?.text }}
            >
              {highestRarity.toUpperCase()} {banner === 'traits' ? 'BLESSING!' : 'BLOOM!'}
            </div>
          </div>
        )}

        {step === 'reveal' && (
          <div className="w-full max-w-5xl h-full flex flex-col justify-between gap-2 py-1">
            <div
              className={`flex-1 min-h-0 grid gap-2 items-center ${
                results.length === 1
                  ? 'grid-cols-1 max-w-xs mx-auto w-full'
                  : 'grid-cols-5 grid-rows-2'
              }`}
            >
              {results.map((entry, idx) => {
                const flipped = revealedFlags[idx];
                if (entry.kind === 'unit') {
                  const res = entry.data;
                  const rc = RARITY_COLORS[res.unit.rarity];
                  return (
                    <div
                      key={`u-${res.unit.id}-${idx}`}
                      className="perspective-card h-full max-h-[148px] w-full"
                    >
                      <div
                        className="preserve-3d relative w-full h-full transition-transform duration-500 rounded-xl"
                        style={{
                          transform: flipped ? 'rotateY(0deg)' : 'rotateY(180deg)',
                        }}
                      >
                        <div
                          className="w-full h-full rounded-xl bg-white p-2 flex flex-col justify-between shadow-sm"
                          style={{ border: `2px solid ${rc.border}` }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: rc.bg, color: rc.text }}
                            >
                              {res.unit.rarity}
                            </span>
                            {res.isNew ? (
                              <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-500 text-white">
                                NEW!
                              </span>
                            ) : res.refundNectar > 0 ? (
                              <span className="text-[9px] font-mono-num font-bold text-amber-700">
                                +{res.refundNectar}
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold text-amber-600 flex items-center">
                                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500 mr-0.5" />
                                {res.newStarLevel}★
                              </span>
                            )}
                          </div>

                          <div className="flex flex-col items-center text-center">
                            <UnitSpriteIcon unit={res.unit} size={results.length === 1 ? 54 : 36} />
                            <div className="text-[11px] font-extrabold text-[#0F172A] leading-tight line-clamp-1 mt-1">
                              {res.unit.name}
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[9px] text-slate-500 font-semibold">
                            <span className="uppercase">{res.unit.category}</span>
                            <span className="font-mono-num text-sky-700 font-bold">
                              {res.unit.cost} Dew
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                const res = entry.data;
                const rc = RARITY_COLORS[res.trait.rarity];
                return (
                  <div
                    key={`t-${res.trait.id}-${idx}`}
                    className="perspective-card h-full max-h-[148px] w-full"
                  >
                    <div
                      className="preserve-3d relative w-full h-full transition-transform duration-500 rounded-xl"
                      style={{
                        transform: flipped ? 'rotateY(0deg)' : 'rotateY(180deg)',
                      }}
                    >
                      <div
                        className="w-full h-full rounded-xl bg-white p-2.5 flex flex-col justify-between shadow-sm"
                        style={{ border: `2px solid ${rc.border}` }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: rc.bg, color: rc.text }}
                          >
                            {res.trait.rarity}
                          </span>
                          {res.isNew ? (
                            <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-violet-600 text-white">
                              NEW!
                            </span>
                          ) : res.refundNectar > 0 ? (
                            <span className="text-[9px] font-mono-num font-bold text-amber-700">
                              +{res.refundNectar}
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold text-amber-600 flex items-center">
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500 mr-0.5" />
                              {res.newStarLevel}★
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col items-center text-center">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center border"
                            style={{
                              backgroundColor: res.trait.accentColor,
                              borderColor: res.trait.color,
                            }}
                          >
                            <Wand2 className="w-4 h-4" style={{ color: res.trait.color }} />
                          </div>
                          <div className="text-[11px] font-extrabold text-[#0F172A] leading-tight line-clamp-1 mt-1">
                            {res.trait.name}
                          </div>
                        </div>

                        <div className="text-[9px] font-bold text-center text-slate-600 line-clamp-2 leading-tight">
                          {res.trait.buffLabel}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="shrink-0 flex items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={goldenNectar < singleCost}
                onClick={() => startSummon(1)}
                className="min-h-[42px] px-4 rounded-xl bento-card text-xs font-bold text-[#0F172A] hover:bg-slate-50 disabled:opacity-45 active:scale-95"
              >
                Roll 1x ({singleCost})
              </button>
              <button
                type="button"
                disabled={goldenNectar < multiCost}
                onClick={() => startSummon(10)}
                className={`min-h-[42px] px-4 rounded-xl text-white text-xs font-extrabold disabled:opacity-45 active:scale-95 ${
                  banner === 'traits'
                    ? 'bg-violet-600 hover:bg-violet-500'
                    : 'bg-amber-500 hover:bg-amber-400'
                }`}
              >
                Roll 10x ({multiCost})
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-xl bg-[#0F172A] text-white text-xs font-bold hover:bg-slate-800 active:scale-95"
              >
                Back to Hub
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
