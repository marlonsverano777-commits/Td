export type UnitCategory = 'farm' | 'plant' | 'summoner';
export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic';
export type MovementLayer = 'ground' | 'airborne' | 'underground';
export type MapId = 'sunlit_meadow' | 'twilight_cavern';
export type Difficulty = 'easy' | 'normal' | 'nightmare';
export type GameMode = 'ai' | 'local_duel';
export type VfxIntensity = 'low' | 'high' | 'overdrive';
export type CameraMode = 'top_2d' | 'angled_25d';
export type GamePhaseId = 'sprout' | 'bloom' | 'overgrowth';
export type TargetPriority = 'FIRST' | 'STRONG' | 'CLOSE' | 'AIR_SUB';
export type GachaBanner = 'units' | 'traits';

export type AttackBehavior =
  | 'projectile'
  | 'radial_thorns'
  | 'splash_lob'
  | 'flak_air'
  | 'seismic_slam'
  | 'acid_puddle'
  | 'gatling'
  | 'spore_mortar'
  | 'railgun_laser'
  | 'root_spikes'
  | 'flame_cone'
  | 'prism_chain'
  | 'void_chomp'
  | 'tectonic_boulder'
  | 'tesla_fork'
  | 'solar_orbital'
  | 'yggdrasil_barrage';

export interface BugTemplate {
  name: string;
  layer: MovementLayer;
  hybridToLayer?: MovementLayer;
  hp: number;
  speed: number;
  treeDamage: number;
  bountyDew: number;
  spawnCount?: number;
  color: string;
  accentColor: string;
  size: number;
  shape:
    | 'ant'
    | 'mosquito'
    | 'worm'
    | 'pillbug'
    | 'firefly'
    | 'beetle'
    | 'hornet'
    | 'mole'
    | 'termite'
    | 'cicada'
    | 'mantis'
    | 'dragonfly'
    | 'spider'
    | 'bombardier'
    | 'wasp'
    | 'scorpion'
    | 'moth'
    | 'stag_boss'
    | 'wyrm_boss';
  isBoss?: boolean;
}

export interface UnitDef {
  id: number;
  name: string;
  category: UnitCategory;
  rarity: Rarity;
  cost: number;
  cooldown: number;
  description: string;
  color: string;
  glowColor: string;
  dewPerCycle?: number;
  cycleSeconds?: number;
  speedAuraBonus?: number;
  hitsLayers?: MovementLayer[];
  damage?: number;
  range?: number;
  fireRate?: number;
  behavior?: AttackBehavior;
  splashRadius?: number;
  treeHealPerCycle?: number;
  spawnInterval?: number;
  bug?: BugTemplate;
}

export interface PetDef {
  id: string;
  name: string;
  description: string;
  buffLabel: string;
  color: string;
  accentColor: string;
  dewIncomeBonus: number;
  plantSpeedBonus: number;
  bugSpeedBonus: number;
  treeMaxHpBonus: number;
  airborneDamageBonus: number;
  treeRegenPer10s: number;
}

export interface TraitDef {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
  buffLabel: string;
  color: string;
  accentColor: string;
  startingDewBonus?: number;
  dewIncomeBonus?: number;
  bountyDewBonus?: number;
  plantDamageBonus?: number;
  plantSpeedBonus?: number;
  plantRangeBonus?: number;
  splashRadiusBonus?: number;
  airborneDamageBonus?: number;
  undergroundDamageBonus?: number;
  critChance?: number;
  critMult?: number;
  cooldownReduction?: number;
  bugSpeedBonus?: number;
  bugHpBonus?: number;
  summonRateBonus?: number;
  treeMaxHpBonus?: number;
  vampiricHealEvery15Kills?: number;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  email: string;
  role: 'player' | 'admin';
  goldenNectar: number;
  unlockedUnits: Record<string, number>;
  unlockedPets: string[];
  unlockedTraits: Record<string, number>;
  equippedDeck: number[];
  equippedPet: string;
  equippedTrait: string;
  wins: number;
  losses: number;
  isGuest?: boolean;
}

export interface AdminSettings {
  gameSpeed: 1 | 2 | 4;
  dewMultiplier: number;
  vfxIntensity: VfxIntensity;
  instantCooldowns: boolean;
}

export interface GachaPullResult {
  unit: UnitDef;
  isNew: boolean;
  newStarLevel: number;
  refundNectar: number;
}

export interface TraitGachaPullResult {
  trait: TraitDef;
  isNew: boolean;
  newStarLevel: number;
  refundNectar: number;
}

export interface FertileZone {
  id: string;
  owner: 1 | 2;
  x: number;
  y: number;
  radius: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  mechanicName: string;
  mechanicDesc: string;
  worldWidth: number;
  worldHeight: number;
  treeMaxHp: number;
  p1TreePos: { x: number; y: number };
  p2TreePos: { x: number; y: number };
  fertileZones: FertileZone[];
  p1DefensePaths: {
    upper: { x: number; y: number }[];
    lower: { x: number; y: number }[];
    underground: { x: number; y: number }[];
  };
  p2DefensePaths: {
    upper: { x: number; y: number }[];
    lower: { x: number; y: number }[];
    underground: { x: number; y: number }[];
  };
}

export interface InspectedTowerSnapshot {
  id: string;
  owner: 1 | 2;
  unitId: number;
  level: number;
  priority: TargetPriority;
  totalSpent: number;
  upgradeCost: number | null;
  sellRefund: number;
  isFertile: boolean;
  currentStatLabel: string;
  nextStatLabel: string | null;
  screenX: number;
  screenY: number;
}

export interface TowerCounts {
  total: number;
  farm: number;
  summoner: number;
  plant: number;
}

export interface HudSnapshot {
  p1Hp: number;
  p1MaxHp: number;
  p2Hp: number;
  p2MaxHp: number;
  p1Dew: number;
  p2Dew: number;
  matchTime: number;
  phase: GamePhaseId;
  passiveDewPerSec: number;
  activeP1Bugs: number;
  activeP2Bugs: number;
  cooldownsP1: Record<number, number>;
  cooldownsP2: Record<number, number>;
  p1TowerCounts: TowerCounts;
  p2TowerCounts: TowerCounts;
  maxSummonerCap: number;
  nextSummonerUnlockInSec: number;
  p1UnitCounts: Record<number, number>;
  p2UnitCounts: Record<number, number>;
  inspectedTower: InspectedTowerSnapshot | null;
  winner: 1 | 2 | null;
  p1DamageDealt: number;
  p1BugsSummoned: number;
  p1DewEarned: number;
}
