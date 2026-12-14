import { TRAIT_MAP, TRAITS, UNITS, UNIT_MAP } from '../data/roster';
import {
  Difficulty,
  GachaPullResult,
  GameMode,
  GamePhaseId,
  MapId,
  MovementLayer,
  PlayerProfile,
  Rarity,
  TowerCounts,
  TraitDef,
  TraitGachaPullResult,
  UnitCategory,
  UnitDef,
} from '../types/game';
import { MAPS } from './maps';

export const AUTHORIZED_ADMIN_EMAILS = [
  'sullenshades@gmail.com',
  'marlonsverano777@gmail.com',
] as const;

export const MAX_DEFENDERS = 15;
export const MAX_FARMS = 2;
export const BASE_SUMMONERS = 5;
export const SUMMONER_FAST_RAMP_SEC = 300; // 5:00 mark -> +1 every 30s afterwards

export function getMaxSummonerCap(matchTimeSec: number): number {
  const t = Math.max(0, matchTimeSec);
  if (t < SUMMONER_FAST_RAMP_SEC) {
    return BASE_SUMMONERS + Math.floor(t / 60);
  }
  return BASE_SUMMONERS + 5 + Math.floor((t - SUMMONER_FAST_RAMP_SEC) / 30);
}

export function getNextSummonerIncreaseCountdownSec(matchTimeSec: number): number {
  const t = Math.max(0, matchTimeSec);
  if (t < SUMMONER_FAST_RAMP_SEC) {
    const intoMin = t % 60;
    return Math.max(1, Math.ceil(60 - intoMin));
  }
  const intoHalfMin = (t - SUMMONER_FAST_RAMP_SEC) % 30;
  return Math.max(1, Math.ceil(30 - intoHalfMin));
}

export function getMaxTowersForCategory(category: UnitCategory, matchTimeSec = 0): number {
  if (category === 'farm') return MAX_FARMS;
  if (category === 'summoner') return getMaxSummonerCap(matchTimeSec);
  return MAX_DEFENDERS;
}

export function isAuthorizedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const norm = email.trim().toLowerCase();
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(norm);
}

export function isAuthorizedAdminProfile(
  profile: Pick<PlayerProfile, 'email' | 'isGuest'> | null | undefined
): boolean {
  if (!profile || profile.isGuest) return false;
  return isAuthorizedAdminEmail(profile.email);
}

/**
 * Strict 3-layer targeting rule:
 * - Ground bugs are hit by any plant with 'ground'
 * - Airborne bugs are ONLY hit by plants with 'airborne'
 * - Underground bugs are ONLY hit by plants with 'underground'
 */
export function canPlantHitLayer(
  hitsLayers: MovementLayer[] | undefined,
  bugLayer: MovementLayer
): boolean {
  if (!hitsLayers || hitsLayers.length === 0) return false;
  return hitsLayers.includes(bugLayer);
}

/**
 * Hybrid layer calculation (e.g. #36 Goliath Cicada Cocoon):
 * Travels Underground for the first 50% of the lane, then erupts Airborne.
 */
export function computeEffectiveBugLayer(
  baseLayer: MovementLayer,
  hybridToLayer: MovementLayer | undefined,
  progress01: number
): MovementLayer {
  if (hybridToLayer && progress01 >= 0.5) {
    return hybridToLayer;
  }
  return baseLayer;
}

/**
 * +10% stats per duplicate star level above 1-star, capped at 5 stars (+40%).
 */
export function applyStarScaling(baseValue: number, starLevel: number): number {
  const clamped = Math.max(1, Math.min(5, Math.floor(starLevel || 1)));
  return baseValue * (1 + (clamped - 1) * 0.1);
}

/**
 * Time-Locked Rarity & Economy Phases:
 * 0:00 - 1:30 (Sprout): Common & Rare only, +6 Dew/s
 * 1:30 - 3:00 (Bloom): Epic unlocks, +10 Dew/s
 * 3:00+ (Overgrowth): Legendary & Mythic unlock, +15 Dew/s
 */
export function getGamePhaseInfo(matchTimeSec: number): {
  phase: GamePhaseId;
  label: string;
  passiveDewPerSec: number;
} {
  if (matchTimeSec < 90) {
    return { phase: 'sprout', label: 'Sprout Phase', passiveDewPerSec: 6 };
  }
  if (matchTimeSec < 180) {
    return { phase: 'bloom', label: 'Bloom Phase', passiveDewPerSec: 10 };
  }
  return { phase: 'overgrowth', label: 'Overgrowth Phase', passiveDewPerSec: 15 };
}

/**
 * Rarity timer locks removed: all rarities are deployable from 0:00 if you can afford their Dewdrop cost.
 */
export function getRarityUnlockTimeSec(_rarity: Rarity): number {
  return 0;
}

export function getRarityUnlockCountdownSec(_rarity: Rarity, _matchTimeSec: number): number {
  return 0;
}

export function isRarityUnlockedAtTime(_rarity: Rarity, _matchTimeSec: number): boolean {
  return true;
}

export function computeMatchNectarReward(
  won: boolean,
  mode: GameMode,
  difficulty: Difficulty
): number {
  if (!won) return 1000;
  if (mode === 'local_duel') return 5000;
  if (difficulty === 'easy') return 4500;
  if (difficulty === 'nightmare') return 6000;
  return 5000;
}

/**
 * Anti-spam duplicate scaling: each existing active copy on field costs +25% more Dewdrops.
 */
export function computeTowerPlacementCost(baseCost: number, existingSameUnitCount: number): number {
  const copies = Math.max(0, Math.floor(existingSameUnitCount));
  return Math.round(baseCost * (1 + copies * 0.25));
}

export function canPlaceMoreTowers(
  counts: TowerCounts,
  category: UnitCategory,
  matchTimeSec = 0
): { allowed: boolean; reason?: string } {
  const maxCat = getMaxTowersForCategory(category, matchTimeSec);
  if (counts[category] >= maxCat) {
    const label = category === 'farm' ? 'Farms' : category === 'summoner' ? 'Summoners' : 'Defenders';
    return { allowed: false, reason: `Max ${maxCat} ${label} reached` };
  }
  return { allowed: true };
}

/**
 * Distance from point (px, py) to line segment (ax, ay)-(bx, by).
 */
export function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function isPointInFertileZone(mapId: MapId, owner: 1 | 2, x: number, y: number): boolean {
  if (mapId !== 'sunlit_meadow') return false;
  const map = MAPS[mapId];
  for (const z of map.fertileZones) {
    if (z.owner !== owner) continue;
    if (Math.hypot(x - z.x, y - z.y) <= z.radius) return true;
  }
  return false;
}

/**
 * Free placement validation on friendly turf:
 * Checks friendly side bounds, path clearance, Mother Tree clearance, and other towers.
 */
export function isValidTurfPosition(
  mapId: MapId,
  owner: 1 | 2,
  x: number,
  y: number,
  existingTowers: { x: number; y: number }[]
): { valid: boolean; reason?: string; isFertile: boolean } {
  const map = MAPS[mapId];
  const minX = owner === 1 ? 68 : 675;
  const maxX = owner === 1 ? 605 : 1212;
  if (x < minX || x > maxX || y < 62 || y > 658) {
    return { valid: false, reason: 'Outside friendly garden turf', isFertile: false };
  }

  const treePos = owner === 1 ? map.p1TreePos : map.p2TreePos;
  if (Math.hypot(x - treePos.x, y - treePos.y) < 78) {
    return { valid: false, reason: 'Too close to Mother Tree', isFertile: false };
  }

  // Center portal exclusion
  if (Math.hypot(x - 640, y - 360) < 58) {
    return { valid: false, reason: 'Too close to Hive Rift', isFertile: false };
  }

  const defPaths = owner === 1 ? map.p1DefensePaths : map.p2DefensePaths;
  const pathLists = [defPaths.upper, defPaths.lower];
  for (const pts of pathLists) {
    for (let i = 0; i < pts.length - 1; i++) {
      if (distToSegment(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) < 42) {
        return { valid: false, reason: 'Cannot build on dirt path', isFertile: false };
      }
    }
  }

  for (const t of existingTowers) {
    if (Math.hypot(x - t.x, y - t.y) < 44) {
      return { valid: false, reason: 'Too close to another unit', isFertile: false };
    }
  }

  return {
    valid: true,
    isFertile: isPointInFertileZone(mapId, owner, x, y),
  };
}

/**
 * Map 1 Fertile Soil bonus: +15% attack speed to Plant Defenders or +15% Dewdrop yield to Farms.
 */
export function computeTileBonus(
  mapId: MapId,
  isFertile: boolean,
  category: UnitCategory
): { attackSpeedMult: number; dewYieldMult: number } {
  if (mapId === 'sunlit_meadow' && isFertile) {
    if (category === 'plant') return { attackSpeedMult: 1.15, dewYieldMult: 1 };
    if (category === 'farm') return { attackSpeedMult: 1, dewYieldMult: 1.15 };
  }
  return { attackSpeedMult: 1, dewYieldMult: 1 };
}

/**
 * In-match Tower Upgrades (Lv. 1 -> Lv. 5) and 75% Sell refund.
 */
export function computeUpgradeCost(baseUnitCost: number, currentLevel: number): number | null {
  if (currentLevel >= 5) return null;
  const lv = Math.max(1, Math.min(4, Math.floor(currentLevel)));
  return Math.round(baseUnitCost * (0.65 + lv * 0.35));
}

export function computeLevelMultiplier(towerLevel: number): {
  powerMult: number;
  rateMult: number;
  rangeMult: number;
} {
  const lv = Math.max(1, Math.min(5, Math.floor(towerLevel)));
  const bonusSteps = lv - 1;
  return {
    powerMult: 1 + bonusSteps * 0.24,
    rateMult: 1 + bonusSteps * 0.08,
    rangeMult: 1 + bonusSteps * 0.05,
  };
}

export function computeSellRefund(totalDewSpent: number): number {
  return Math.max(1, Math.round(totalDewSpent * 0.75));
}

/**
 * Strict Bypass Rule: Summoned bugs NEVER fight or collide with opposing summoned bugs.
 */
export function checkBugBypass(bugAOwner: 1 | 2, bugBOwner: 1 | 2): { canCollide: boolean; damage: number } {
  void bugAOwner;
  void bugBOwner;
  return { canCollide: false, damage: 0 };
}

export function checkMotherTreeVictory(p1Hp: number, p2Hp: number): 1 | 2 | null {
  if (p2Hp <= 0 && p1Hp > 0) return 1;
  if (p1Hp <= 0 && p2Hp > 0) return 2;
  if (p1Hp <= 0 && p2Hp <= 0) return 1;
  return null;
}

const RARITY_WEIGHTS: { rarity: Rarity; weight: number }[] = [
  { rarity: 'Common', weight: 52 },
  { rarity: 'Rare', weight: 28 },
  { rarity: 'Epic', weight: 13 },
  { rarity: 'Legendary', weight: 5.5 },
  { rarity: 'Mythic', weight: 1.5 },
];

export function rollRarity(rng: () => number = Math.random): Rarity {
  const total = RARITY_WEIGHTS.reduce((acc, r) => acc + r.weight, 0);
  let roll = rng() * total;
  for (const entry of RARITY_WEIGHTS) {
    roll -= entry.weight;
    if (roll <= 0) return entry.rarity;
  }
  return 'Common';
}

export function performGachaPull(
  count: 1 | 10,
  currentUnlocked: Record<string, number>,
  rng: () => number = Math.random
): { results: GachaPullResult[]; updatedUnlocked: Record<string, number>; bonusNectar: number } {
  const updated: Record<string, number> = { ...currentUnlocked };
  const results: GachaPullResult[] = [];
  let bonusNectar = 0;

  for (let i = 0; i < count; i++) {
    let rarity = rollRarity(rng);
    if (count === 10 && i === 9 && rarity === 'Common') {
      rarity = 'Rare';
    }
    const pool: UnitDef[] = UNITS.filter((u) => u.rarity === rarity);
    const chosen = pool[Math.floor(rng() * pool.length)] || UNIT_MAP[3];
    const key = String(chosen.id);
    const prevStar = updated[key] || 0;
    let isNew = false;
    let newStarLevel = prevStar;
    let refundNectar = 0;

    if (prevStar === 0) {
      isNew = true;
      newStarLevel = 1;
      updated[key] = 1;
    } else if (prevStar < 5) {
      newStarLevel = prevStar + 1;
      updated[key] = newStarLevel;
    } else {
      newStarLevel = 5;
      refundNectar = rarity === 'Mythic' ? 120 : rarity === 'Legendary' ? 100 : 60;
      bonusNectar += refundNectar;
    }

    results.push({
      unit: chosen,
      isNew,
      newStarLevel,
      refundNectar,
    });
  }

  return { results, updatedUnlocked: updated, bonusNectar };
}

export function computeTraitPotencyMult(starLevel: number): number {
  const clamped = Math.max(1, Math.min(5, Math.floor(starLevel || 1)));
  return 1 + (clamped - 1) * 0.1;
}

export function performTraitGachaPull(
  count: 1 | 10,
  currentUnlockedTraits: Record<string, number>,
  rng: () => number = Math.random
): {
  results: TraitGachaPullResult[];
  updatedUnlockedTraits: Record<string, number>;
  bonusNectar: number;
} {
  const updated: Record<string, number> = { ...currentUnlockedTraits };
  const results: TraitGachaPullResult[] = [];
  let bonusNectar = 0;

  for (let i = 0; i < count; i++) {
    let rarity = rollRarity(rng);
    if (count === 10 && i === 9 && rarity === 'Common') {
      rarity = 'Rare';
    }
    const pool: TraitDef[] = TRAITS.filter((t) => t.rarity === rarity);
    const chosen = pool[Math.floor(rng() * pool.length)] || TRAIT_MAP.sunlit_sapling || TRAITS[0];
    const key = chosen.id;
    const prevStar = updated[key] || 0;
    let isNew = false;
    let newStarLevel = prevStar;
    let refundNectar = 0;

    if (prevStar === 0) {
      isNew = true;
      newStarLevel = 1;
      updated[key] = 1;
    } else if (prevStar < 5) {
      newStarLevel = prevStar + 1;
      updated[key] = newStarLevel;
    } else {
      newStarLevel = 5;
      refundNectar = rarity === 'Mythic' ? 140 : rarity === 'Legendary' ? 110 : 70;
      bonusNectar += refundNectar;
    }

    results.push({
      trait: chosen,
      isNew,
      newStarLevel,
      refundNectar,
    });
  }

  return { results, updatedUnlockedTraits: updated, bonusNectar };
}
