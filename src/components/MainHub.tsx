import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Layers,
  Lock,
  LogOut,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Sparkles,
  Swords,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  PET_MAP,
  PETS,
  RARITY_COLORS,
  TRAIT_MAP,
  TRAITS,
  UNITS,
  UNIT_MAP,
} from '../data/roster';
import {
  computeMatchNectarReward,
  computeTraitPotencyMult,
  isAuthorizedAdminProfile,
} from '../game/rules';
import { soundEngine } from '../audio/soundEngine';
import {
  CameraMode,
  Difficulty,
  GachaBanner,
  GameMode,
  MapId,
  MovementLayer,
  PlayerProfile,
  UnitCategory,
  UnitDef,
} from '../types/game';
import { PetSpriteIcon, UnitSpriteIcon } from './UnitSpriteIcon';

interface Props {
  profile: PlayerProfile;
  mapId: MapId;
  cameraMode: CameraMode;
  muted: boolean;
  isFullscreen: boolean;
  onChangeMap: (m: MapId) => void;
  onChangeCamera: (c: CameraMode) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onOpenAdmin: () => void;
  onOpenGacha: (banner?: GachaBanner) => void;
  onUpdateProfile: (next: PlayerProfile) => void;
  onStartMatch: (mapId: MapId, mode: GameMode, difficulty: Difficulty) => void;
  onSignOut: () => void;
}

type HubTab = 'play' | 'deck' | 'traits';
type FilterTab = 'ALL' | 'DEF' | 'FARM' | 'BUG';
type OwnershipFilter = 'ALL' | 'UNLOCKED' | 'LOCKED';

function roleMeta(cat: UnitCategory): { label: string; dot: string; border: string } {
  if (cat === 'farm') return { label: 'FARM', dot: '#F59E0B', border: 'border-amber-400' };
  if (cat === 'summoner') return { label: 'SUM', dot: '#7C3AED', border: 'border-violet-400' };
  return { label: 'DEF', dot: '#10B981', border: 'border-emerald-400' };
}

function layerShort(unit: UnitDef): string {
  if (unit.category === 'farm') return 'ECO';
  const layers: MovementLayer[] =
    unit.category === 'plant'
      ? unit.hitsLayers || ['ground']
      : unit.bug
      ? [unit.bug.layer]
      : ['ground'];
  if (layers.includes('airborne') && layers.includes('underground')) return 'ALL';
  if (layers.includes('airborne')) return 'AIR';
  if (layers.includes('underground')) return 'SUB';
  return 'GND';
}

export const MainHub: React.FC<Props> = ({
  profile,
  mapId,
  cameraMode,
  muted,
  isFullscreen,
  onChangeMap,
  onChangeCamera,
  onToggleMute,
  onToggleFullscreen,
  onOpenAdmin,
  onOpenGacha,
  onUpdateProfile,
  onStartMatch,
  onSignOut,
}) => {
  const [hubTab, setHubTab] = useState<HubTab>('play');
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('ALL');
  const [unitPage, setUnitPage] = useState(0);
  const [traitFilter, setTraitFilter] = useState<OwnershipFilter>('ALL');
  const [traitPage, setTraitPage] = useState(0);
  const [selectedDeckSlot, setSelectedDeckSlot] = useState<number>(0);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [gameMode, setGameMode] = useState<GameMode>('ai');

  const isAdmin = isAuthorizedAdminProfile(profile);
  const ownedCount = Object.keys(profile.unlockedUnits || {}).length;
  const lockedCount = Math.max(0, UNITS.length - ownedCount);
  const unlockedTraits = profile.unlockedTraits || {};
  const ownedTraitsCount = Object.keys(unlockedTraits).length;
  const lockedTraitsCount = Math.max(0, TRAITS.length - ownedTraitsCount);

  const activePet = PET_MAP[profile.equippedPet] || PETS[0];
  const equippedTrait = profile.equippedTrait ? TRAIT_MAP[profile.equippedTrait] || null : null;
  const equippedTraitStars = equippedTrait ? unlockedTraits[equippedTrait.id] || 1 : 0;

  const filteredUnits = useMemo(() => {
    const list = UNITS.filter((u) => {
      if (filter === 'DEF' && u.category !== 'plant') return false;
      if (filter === 'FARM' && u.category !== 'farm') return false;
      if (filter === 'BUG' && u.category !== 'summoner') return false;
      const isOwned = (profile.unlockedUnits[String(u.id)] || 0) > 0;
      if (ownershipFilter === 'UNLOCKED' && !isOwned) return false;
      if (ownershipFilter === 'LOCKED' && isOwned) return false;
      return true;
    });
    if (ownershipFilter === 'ALL') {
      return [...list].sort((a, b) => {
        const aOwned = (profile.unlockedUnits[String(a.id)] || 0) > 0 ? 1 : 0;
        const bOwned = (profile.unlockedUnits[String(b.id)] || 0) > 0 ? 1 : 0;
        if (aOwned !== bOwned) return bOwned - aOwned;
        return a.id - b.id;
      });
    }
    return list;
  }, [filter, ownershipFilter, profile.unlockedUnits]);

  const unitPageSize = 8;
  const totalUnitPages = Math.max(1, Math.ceil(filteredUnits.length / unitPageSize));
  const safeUnitPage = Math.min(unitPage, totalUnitPages - 1);
  const pageUnits = filteredUnits.slice(
    safeUnitPage * unitPageSize,
    safeUnitPage * unitPageSize + unitPageSize
  );

  const filteredTraits = useMemo(() => {
    const list = TRAITS.filter((t) => {
      const owned = (unlockedTraits[t.id] || 0) > 0;
      if (traitFilter === 'UNLOCKED' && !owned) return false;
      if (traitFilter === 'LOCKED' && owned) return false;
      return true;
    });
    if (traitFilter === 'ALL') {
      return [...list].sort((a, b) => {
        const aOwned = (unlockedTraits[a.id] || 0) > 0 ? 1 : 0;
        const bOwned = (unlockedTraits[b.id] || 0) > 0 ? 1 : 0;
        if (aOwned !== bOwned) return bOwned - aOwned;
        return 0;
      });
    }
    return list;
  }, [traitFilter, unlockedTraits]);

  const traitPageSize = 6;
  const totalTraitPages = Math.max(1, Math.ceil(filteredTraits.length / traitPageSize));
  const safeTraitPage = Math.min(traitPage, totalTraitPages - 1);
  const pageTraits = filteredTraits.slice(
    safeTraitPage * traitPageSize,
    safeTraitPage * traitPageSize + traitPageSize
  );

  const handleEquipUnit = (unitId: number) => {
    if (!profile.unlockedUnits[String(unitId)]) return;
    const deck = [...profile.equippedDeck];
    const existingIdx = deck.indexOf(unitId);
    if (existingIdx !== -1) {
      const prev = deck[selectedDeckSlot];
      deck[selectedDeckSlot] = unitId;
      deck[existingIdx] = prev;
    } else {
      deck[selectedDeckSlot] = unitId;
    }
    soundEngine.playEquip();
    onUpdateProfile({ ...profile, equippedDeck: deck });
  };

  const handleSelectPet = (petId: string) => {
    const unlocked = profile.unlockedPets?.length ? profile.unlockedPets : [PETS[0].id];
    if (!unlocked.includes(petId)) return;
    soundEngine.playDewdropChime();
    onUpdateProfile({ ...profile, equippedPet: petId });
  };

  const handleToggleEquipTrait = (traitId: string) => {
    if (!(unlockedTraits[traitId] > 0)) return;
    soundEngine.playEquip();
    onUpdateProfile({
      ...profile,
      equippedTrait: profile.equippedTrait === traitId ? '' : traitId,
    });
  };

  const winReward = computeMatchNectarReward(true, gameMode, difficulty);

  return (
    <div className="w-dvw h-dvh overflow-hidden bg-[#F8F7F2] text-[#0F172A] p-2 sm:p-3 flex flex-col gap-2">
      {/* Slim Top Navigation Bar (44px) */}
      <header className="h-[44px] shrink-0 bento-card rounded-xl px-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs sm:text-sm font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap">
            Verdant Clash
          </span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-mono-num font-bold">
            v6
          </span>
        </div>

        {/* Center Navigation Tabs + Gacha CTA */}
        <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
          {(
            [
              { id: 'play', label: 'Play', icon: Swords },
              { id: 'deck', label: 'Deck', icon: Layers },
              { id: 'traits', label: 'Traits & Pets', icon: Wand2 },
            ] as { id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((t) => {
            const Icon = t.icon;
            const active = hubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiTap();
                  setHubTab(t.id);
                }}
                className={`h-[32px] px-2.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-sm border border-slate-200'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-600' : 'text-slate-500'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiTap();
              onOpenGacha('units');
            }}
            className="h-[32px] px-2.5 sm:px-3.5 rounded-lg bg-gradient-to-r from-amber-500 to-purple-600 text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1.5 shadow-sm hover:brightness-105 active:scale-95 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-100" />
            <span>Gacha</span>
          </button>
        </nav>

        {/* Right Status & Quick Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="h-[34px] px-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-1 shrink-0">
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-mono-num text-xs font-extrabold text-amber-800">
              {profile.goldenNectar.toLocaleString()}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="h-[34px] w-[34px] rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center active:scale-95"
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
            className="h-[34px] w-[34px] rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 flex items-center justify-center active:scale-95"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="h-[34px] px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 active:scale-95"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span className="hidden md:inline">ADMIN</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign Out"
            className="h-[34px] w-[34px] rounded-lg bg-slate-100 hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-600 flex items-center justify-center active:scale-95"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* TAB 1: PLAY ARENA */}
      {hubTab === 'play' && (
        <main className="flex-1 min-h-0 grid grid-cols-12 gap-2.5 sm:gap-3">
          {/* Left: Arena & Match Settings */}
          <section className="col-span-7 bento-card rounded-2xl p-3 sm:p-4 flex flex-col justify-between gap-2 min-h-0">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                  1v1 Battle Setup
                </h2>
                <p className="text-[11px] text-slate-500">
                  All unit rarities deploy from 0:00 — higher rarities cost more Dewdrops.
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-bold uppercase text-slate-400">Record</div>
                <div className="font-mono-num text-xs sm:text-sm font-extrabold text-[#0F172A]">
                  {profile.wins}W – {profile.losses}L
                </div>
              </div>
            </div>

            {/* Map Selector */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'sunlit_meadow',
                    name: 'Sunlit Meadow',
                    note: 'Fertile Soil +15% Speed & Yield',
                  },
                  {
                    id: 'twilight_cavern',
                    name: 'Twilight Cavern',
                    note: 'Crystal Caves · Faster Swarm Lanes',
                  },
                ] as { id: MapId; name: string; note: string }[]
              ).map((m) => {
                const active = mapId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiTap();
                      onChangeMap(m.id);
                    }}
                    className={`rounded-xl border-2 p-2.5 text-left transition-all active:scale-95 ${
                      active
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                        <MapIcon
                          className={`w-3.5 h-3.5 ${
                            active ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                        {m.name}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1 leading-tight">{m.note}</div>
                  </button>
                );
              })}
            </div>

            {/* Difficulty & Mode + Camera */}
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-7 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  AI Bot Difficulty &amp; Victory Reward
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'easy', label: 'Casual', reward: '+4,500' },
                      { id: 'normal', label: 'Tactical', reward: '+5,000' },
                      { id: 'nightmare', label: 'Master', reward: '+6,000' },
                    ] as { id: Difficulty; label: string; reward: string }[]
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      disabled={gameMode === 'local_duel'}
                      onClick={() => {
                        soundEngine.playUiTap();
                        setDifficulty(d.id);
                      }}
                      className={`min-h-[42px] rounded-xl border px-2 py-1 flex flex-col items-center justify-center transition-colors active:scale-95 disabled:opacity-45 ${
                        difficulty === d.id
                          ? 'bg-[#0F172A] border-[#0F172A] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-[11px] font-extrabold leading-tight">{d.label}</span>
                      <span
                        className={`text-[9px] font-mono-num font-bold ${
                          difficulty === d.id ? 'text-amber-300' : 'text-amber-600'
                        }`}
                      >
                        {d.reward}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="col-span-5 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Mode &amp; View
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiTap();
                      setGameMode(gameMode === 'ai' ? 'local_duel' : 'ai');
                    }}
                    className={`min-h-[42px] rounded-xl px-2 text-[11px] font-extrabold border active:scale-95 ${
                      gameMode === 'ai'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-sky-600 border-sky-600 text-white'
                    }`}
                  >
                    {gameMode === 'ai' ? 'vs AI Bot' : 'Local 1v1'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiTap();
                      onChangeCamera(cameraMode === 'top_2d' ? 'angled_25d' : 'top_2d');
                    }}
                    className="min-h-[42px] rounded-xl px-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-extrabold text-[#0F172A] flex items-center justify-center gap-1 active:scale-95"
                  >
                    <Camera className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>{cameraMode === 'top_2d' ? '2D-Top' : '2.5D'}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Right: Active Deck Summary + Trait/Pet + Play CTA */}
          <section className="col-span-5 bento-card rounded-2xl p-3 sm:p-4 flex flex-col justify-between gap-2 bg-gradient-to-br from-emerald-50/70 via-white to-amber-50/40 min-h-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#0F172A]">Active Battle Loadout</span>
              <button
                type="button"
                onClick={() => setHubTab('deck')}
                className="text-[11px] font-bold text-emerald-700 hover:underline"
              >
                Edit Deck →
              </button>
            </div>

            {/* Compact 6-Card Deck Strip (3x2) */}
            <div className="grid grid-cols-3 grid-rows-2 gap-1.5 flex-1 min-h-0">
              {profile.equippedDeck.slice(0, 6).map((uid, idx) => {
                const unit = UNIT_MAP[uid];
                if (!unit) return null;
                const role = roleMeta(unit.category);
                return (
                  <button
                    key={`${uid}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedDeckSlot(idx);
                      setHubTab('deck');
                    }}
                    className={`rounded-xl border bg-white p-1.5 flex flex-col justify-between text-left hover:border-emerald-400 transition-colors active:scale-95 ${role.border}`}
                  >
                    <div className="flex items-center justify-between w-full text-[9px] font-bold">
                      <span className="text-slate-500">{role.label}</span>
                      <span className="font-mono-num text-sky-700">{unit.cost}</span>
                    </div>
                    <div className="flex items-center gap-1 min-w-0">
                      <UnitSpriteIcon unit={unit} size={22} />
                      <span className="text-[10px] font-extrabold text-[#0F172A] truncate">
                        {unit.name}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Pet & Trait Strip */}
            <div className="grid grid-cols-2 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setHubTab('traits')}
                className="rounded-xl bg-white border border-slate-200 hover:border-emerald-400 px-2.5 py-1.5 flex items-center gap-2 text-left active:scale-95"
              >
                <PetSpriteIcon pet={activePet} size={24} />
                <div className="min-w-0">
                  <div className="text-[9px] font-bold uppercase text-slate-400">Pet</div>
                  <div className="text-[11px] font-extrabold text-[#0F172A] truncate">
                    {activePet.name}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setHubTab('traits')}
                className="rounded-xl bg-white border border-slate-200 hover:border-violet-400 px-2.5 py-1.5 flex items-center gap-2 text-left active:scale-95"
              >
                <div className="w-6 h-6 rounded-lg bg-violet-100 flex items-center justify-center shrink-0">
                  <Wand2 className="w-3.5 h-3.5 text-violet-600" />
                </div>
                <div className="min-w-0">
                  <div className="text-[9px] font-bold uppercase text-slate-400">
                    Trait {equippedTrait ? `${equippedTraitStars}★` : ''}
                  </div>
                  <div className="text-[11px] font-extrabold text-[#0F172A] truncate">
                    {equippedTrait ? equippedTrait.name : 'None — Roll Gacha'}
                  </div>
                </div>
              </button>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={() => onStartMatch(mapId, gameMode, difficulty)}
              className="w-full min-h-[48px] shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md active:scale-95 transition-transform"
            >
              <Swords className="w-4 h-4" />
              <span>
                Play 1v1 Duel · Win +{winReward.toLocaleString()} Nectar
              </span>
            </button>
          </section>
        </main>
      )}

      {/* TAB 2: DECK & ARMORY (Spacious 2-Column Layout) */}
      {hubTab === 'deck' && (
        <main className="flex-1 min-h-0 flex gap-2.5 sm:gap-3">
          {/* Left: 6-Slot Active Deck */}
          <section className="w-[34%] bento-card rounded-2xl p-3 flex flex-col justify-between gap-2 min-h-0">
            <div className="flex items-center justify-between shrink-0">
              <span className="text-xs font-extrabold text-[#0F172A]">Active 6-Deck</span>
              <span className="text-[11px] font-bold text-emerald-700">
                Editing Slot #{selectedDeckSlot + 1}
              </span>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-2">
              {profile.equippedDeck.slice(0, 6).map((uid, idx) => {
                const unit = UNIT_MAP[uid];
                if (!unit) return null;
                const role = roleMeta(unit.category);
                const layer = layerShort(unit);
                const isSelected = selectedDeckSlot === idx;
                const stars = profile.unlockedUnits[String(uid)] || 1;
                return (
                  <button
                    key={`${uid}-${idx}`}
                    type="button"
                    onClick={() => setSelectedDeckSlot(idx)}
                    className={`rounded-xl border-2 p-2 flex flex-col justify-between text-left transition-all active:scale-95 ${
                      role.border
                    } ${
                      isSelected ? 'bg-emerald-50 ring-2 ring-sky-500/45' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full text-[9px] font-bold text-slate-500">
                      <span>
                        {role.label} · {layer}
                      </span>
                      <span className="font-mono-num text-sky-700 font-extrabold">{unit.cost}</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <UnitSpriteIcon unit={unit} size={26} />
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-[#0F172A] truncate leading-tight">
                          {unit.name}
                        </div>
                        <div className="text-[10px] font-bold text-amber-600">{stars}★</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setHubTab('play')}
              className="min-h-[42px] shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Ready to Duel</span>
            </button>
          </section>

          {/* Right: Spacious 4x2 Paginated Armory */}
          <section className="w-[66%] bento-card rounded-2xl p-3 flex flex-col justify-between gap-2 min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'DEF', label: 'Defenders' },
                    { id: 'FARM', label: 'Farms' },
                    { id: 'BUG', label: 'Summoners' },
                  ] as { id: FilterTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiTap();
                      setFilter(tab.id);
                      setUnitPage(0);
                    }}
                    className={`h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold transition-colors active:scale-95 whitespace-nowrap ${
                      filter === tab.id
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'ALL', label: `All (${UNITS.length})` },
                    { id: 'UNLOCKED', label: `Unlocked (${ownedCount})` },
                    { id: 'LOCKED', label: `Locked (${lockedCount})` },
                  ] as { id: OwnershipFilter; label: string }[]
                ).map((own) => (
                  <button
                    key={own.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiTap();
                      setOwnershipFilter(own.id);
                      setUnitPage(0);
                    }}
                    className={`h-[30px] px-2.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1 transition-colors active:scale-95 whitespace-nowrap ${
                      ownershipFilter === own.id
                        ? own.id === 'UNLOCKED'
                          ? 'bg-emerald-600 text-white'
                          : own.id === 'LOCKED'
                          ? 'bg-slate-700 text-white'
                          : 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {own.id === 'UNLOCKED' && <Unlock className="w-3 h-3" />}
                    {own.id === 'LOCKED' && <Lock className="w-3 h-3" />}
                    <span>{own.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 4x2 Unit Cards */}
            <div className="flex-1 min-h-0 grid grid-cols-4 grid-rows-2 gap-2">
              {pageUnits.length === 0 ? (
                <div className="col-span-4 row-span-2 flex flex-col items-center justify-center text-center p-4 text-slate-500">
                  <p className="text-sm font-bold text-[#0F172A]">No units match this filter.</p>
                  <p className="text-xs mt-1">
                    Open Unit Seed Pods in Gacha to unlock more defenders, farms, and summoners.
                  </p>
                </div>
              ) : (
                pageUnits.map((unit) => {
                  const star = profile.unlockedUnits[String(unit.id)] || 0;
                  const unlocked = star > 0;
                  const inDeck = profile.equippedDeck.includes(unit.id);
                  const role = roleMeta(unit.category);
                  const layer = layerShort(unit);
                  const rc = RARITY_COLORS[unit.rarity];
                  return (
                    <button
                      key={unit.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleEquipUnit(unit.id)}
                      className={`rounded-xl border p-2 flex flex-col justify-between text-left transition-all ${
                        unlocked
                          ? inDeck
                            ? 'bg-emerald-50/75 border-emerald-500 ring-1 ring-emerald-400 active:scale-95'
                            : 'bg-white border-slate-200 hover:border-sky-400 active:scale-95'
                          : 'bg-slate-100/80 border-slate-200 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full text-[9px] font-extrabold">
                        <span style={{ color: rc.text }}>{unit.rarity}</span>
                        <span className="text-slate-500">
                          {role.label} · {layer}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <UnitSpriteIcon unit={unit} size={28} />
                        <div className="min-w-0">
                          <div className="text-[11px] font-extrabold text-[#0F172A] line-clamp-2 leading-tight">
                            {unit.name}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between w-full text-[10px] font-bold pt-0.5 border-t border-slate-100">
                        <span className="font-mono-num text-sky-700">{unit.cost} Dew</span>
                        {unlocked ? (
                          <span className={inDeck ? 'text-emerald-700' : 'text-amber-600'}>
                            {inDeck ? `${star}★ In Deck` : `${star}★ Equip`}
                          </span>
                        ) : (
                          <span className="text-slate-500 flex items-center gap-0.5">
                            <Lock className="w-3 h-3" />
                            Locked
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="shrink-0 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={safeUnitPage === 0}
                onClick={() => setUnitPage((p) => Math.max(0, p - 1))}
                className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0F172A] disabled:opacity-40 flex items-center gap-1 active:scale-95"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <span className="text-xs font-mono-num font-bold text-slate-600">
                Page {safeUnitPage + 1} / {totalUnitPages}
              </span>
              <button
                type="button"
                disabled={safeUnitPage >= totalUnitPages - 1}
                onClick={() => setUnitPage((p) => Math.min(totalUnitPages - 1, p + 1))}
                className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0F172A] disabled:opacity-40 flex items-center gap-1 active:scale-95"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        </main>
      )}

      {/* TAB 3: BOTANICAL TRAITS & PETS */}
      {hubTab === 'traits' && (
        <main className="flex-1 min-h-0 flex gap-2.5 sm:gap-3">
          {/* Left: 15 Botanical Traits (Unlocked via Trait Gacha) */}
          <section className="w-[62%] bento-card rounded-2xl p-3 flex flex-col justify-between gap-2 min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div>
                <span className="text-xs font-extrabold text-[#0F172A]">
                  Botanical Traits ({ownedTraitsCount}/{TRAITS.length})
                </span>
                <span className="hidden sm:inline text-[11px] text-slate-500 ml-2">
                  Rolled in Trait Gacha · Equip 1 per duel
                </span>
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'ALL', label: `All (${TRAITS.length})` },
                    { id: 'UNLOCKED', label: `Owned (${ownedTraitsCount})` },
                    { id: 'LOCKED', label: `Locked (${lockedTraitsCount})` },
                  ] as { id: OwnershipFilter; label: string }[]
                ).map((own) => (
                  <button
                    key={own.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiTap();
                      setTraitFilter(own.id);
                      setTraitPage(0);
                    }}
                    className={`h-[30px] px-2.5 rounded-lg text-[10px] font-extrabold transition-colors active:scale-95 whitespace-nowrap ${
                      traitFilter === own.id
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {own.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-3 grid-rows-2 gap-2">
              {pageTraits.length === 0 ? (
                <div className="col-span-3 row-span-2 flex flex-col items-center justify-center text-center p-4 gap-2">
                  <p className="text-sm font-bold text-[#0F172A]">
                    {traitFilter === 'UNLOCKED'
                      ? 'No Traits unlocked yet.'
                      : 'No Traits match this filter.'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm">
                    Win AI matches for ~5,000 Nectar, then roll Botanical Trait Pods in Gacha!
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenGacha('traits')}
                    className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-extrabold flex items-center gap-1.5 active:scale-95"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Open Trait Gacha</span>
                  </button>
                </div>
              ) : (
                pageTraits.map((trait) => {
                  const stars = unlockedTraits[trait.id] || 0;
                  const unlocked = stars > 0;
                  const isEquipped = profile.equippedTrait === trait.id;
                  const rc = RARITY_COLORS[trait.rarity];
                  const potency = unlocked ? Math.round((computeTraitPotencyMult(stars) - 1) * 100) : 0;
                  return (
                    <button
                      key={trait.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleToggleEquipTrait(trait.id)}
                      className={`rounded-xl border p-2.5 flex flex-col justify-between text-left transition-all ${
                        unlocked
                          ? isEquipped
                            ? 'bg-violet-50 border-violet-500 ring-1 ring-violet-400 active:scale-95'
                            : 'bg-white border-slate-200 hover:border-violet-400 active:scale-95'
                          : 'bg-slate-100/80 border-slate-200 opacity-65 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full text-[9px] font-extrabold">
                        <span style={{ color: rc.text }}>{trait.rarity}</span>
                        {unlocked ? (
                          <span className="text-amber-600">
                            {stars}★{potency > 0 ? ` (+${potency}%)` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-500 flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            Gacha
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="text-xs font-extrabold text-[#0F172A] leading-tight truncate">
                          {trait.name}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600 line-clamp-2 mt-0.5 leading-snug">
                          {trait.buffLabel}
                        </div>
                      </div>

                      <div className="text-[10px] font-extrabold pt-1 border-t border-slate-100 flex items-center justify-between">
                        <span className={isEquipped ? 'text-violet-700' : unlocked ? 'text-emerald-700' : 'text-slate-400'}>
                          {isEquipped ? 'Equipped (Tap to Remove)' : unlocked ? 'Tap to Equip' : 'Locked'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="shrink-0 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={safeTraitPage === 0}
                onClick={() => setTraitPage((p) => Math.max(0, p - 1))}
                className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0F172A] disabled:opacity-40 flex items-center gap-1 active:scale-95"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenGacha('traits')}
                className="min-h-[34px] px-3.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-extrabold flex items-center gap-1.5 active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Roll Trait Pods (120 / 1,080)</span>
              </button>

              <button
                type="button"
                disabled={safeTraitPage >= totalTraitPages - 1}
                onClick={() => setTraitPage((p) => Math.min(totalTraitPages - 1, p + 1))}
                className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0F172A] disabled:opacity-40 flex items-center gap-1 active:scale-95"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* Right: Companion Pets */}
          <section className="w-[38%] bento-card rounded-2xl p-3 flex flex-col justify-between gap-2 min-h-0">
            <div className="flex items-center justify-between shrink-0">
              <span className="text-xs font-extrabold text-[#0F172A]">Companion Pets</span>
              <span className="text-[10px] font-bold text-emerald-700">
                {profile.unlockedPets?.length || 1}/{PETS.length} Unlocked
              </span>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-1.5">
              {PETS.map((pet) => {
                const unlocked = (profile.unlockedPets || ['dewdrop_slime']).includes(pet.id);
                const active = activePet.id === pet.id;
                return (
                  <button
                    key={pet.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handleSelectPet(pet.id)}
                    className={`rounded-xl border p-2 flex flex-col justify-between text-left transition-all ${
                      unlocked
                        ? active
                          ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-400 active:scale-95'
                          : 'bg-white border-slate-200 hover:border-emerald-400 active:scale-95'
                        : 'bg-slate-100/80 border-slate-200 opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <PetSpriteIcon pet={pet} size={24} />
                      <div className="text-[11px] font-extrabold text-[#0F172A] truncate">
                        {pet.name}
                      </div>
                    </div>
                    <div className="text-[9px] font-semibold text-slate-600 line-clamp-2 leading-tight">
                      {pet.buffLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </main>
      )}
    </div>
  );
};
