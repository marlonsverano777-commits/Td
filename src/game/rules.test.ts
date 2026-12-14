import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStarScaling,
  canPlaceMoreTowers,
  canPlantHitLayer,
  checkBugBypass,
  checkMotherTreeVictory,
  computeEffectiveBugLayer,
  computeLevelMultiplier,
  computeMatchNectarReward,
  computeSellRefund,
  computeTileBonus,
  computeTowerPlacementCost,
  computeTraitPotencyMult,
  computeUpgradeCost,
  getGamePhaseInfo,
  getMaxSummonerCap,
  getNextSummonerIncreaseCountdownSec,
  getRarityUnlockCountdownSec,
  isAuthorizedAdminEmail,
  isAuthorizedAdminProfile,
  isRarityUnlockedAtTime,
  isValidTurfPosition,
  performGachaPull,
  performTraitGachaPull,
} from './rules.ts';
import { TRAITS, UNIT_MAP, UNITS } from '../data/roster.ts';
import { MAPS } from './maps.ts';

test('Roster contains 40 unique units and 1,000 HP Mother Trees', () => {
  assert.equal(UNITS.length, 40);
  const farms = UNITS.filter((u) => u.category === 'farm');
  const plants = UNITS.filter((u) => u.category === 'plant');
  const summoners = UNITS.filter((u) => u.category === 'summoner');
  assert.equal(farms.length, 2);
  assert.equal(plants.length, 18);
  assert.equal(summoners.length, 20);
  assert.equal(MAPS.sunlit_meadow.treeMaxHp, 1000);
  assert.equal(MAPS.twilight_cavern.treeMaxHp, 1000);
});

test('Strict 3-layer targeting rules work as specified', () => {
  assert.equal(canPlantHitLayer(UNIT_MAP[3].hitsLayers, 'ground'), true);
  assert.equal(canPlantHitLayer(UNIT_MAP[3].hitsLayers, 'airborne'), false);
  assert.equal(canPlantHitLayer(UNIT_MAP[3].hitsLayers, 'underground'), false);

  assert.equal(canPlantHitLayer(UNIT_MAP[7].hitsLayers, 'airborne'), true);
  assert.equal(canPlantHitLayer(UNIT_MAP[7].hitsLayers, 'underground'), false);

  assert.equal(canPlantHitLayer(UNIT_MAP[8].hitsLayers, 'underground'), true);
  assert.equal(canPlantHitLayer(UNIT_MAP[8].hitsLayers, 'airborne'), false);

  assert.equal(canPlantHitLayer(UNIT_MAP[19].hitsLayers, 'ground'), true);
  assert.equal(canPlantHitLayer(UNIT_MAP[19].hitsLayers, 'airborne'), true);
  assert.equal(canPlantHitLayer(UNIT_MAP[19].hitsLayers, 'underground'), true);
});

test('Unit #36 Goliath Cicada transitions Underground -> Airborne at 50%', () => {
  const bug36 = UNIT_MAP[36].bug!;
  assert.equal(computeEffectiveBugLayer(bug36.layer, bug36.hybridToLayer, 0.2), 'underground');
  assert.equal(computeEffectiveBugLayer(bug36.layer, bug36.hybridToLayer, 0.5), 'airborne');
});

test('Rarity timer locks are removed while passive Dewdrop income scales across phases', () => {
  assert.equal(getGamePhaseInfo(10).phase, 'sprout');
  assert.equal(getGamePhaseInfo(10).passiveDewPerSec, 6);
  assert.equal(isRarityUnlockedAtTime('Common', 0), true);
  assert.equal(isRarityUnlockedAtTime('Rare', 0), true);
  assert.equal(isRarityUnlockedAtTime('Epic', 0), true);
  assert.equal(isRarityUnlockedAtTime('Legendary', 0), true);
  assert.equal(isRarityUnlockedAtTime('Mythic', 0), true);
  assert.equal(getRarityUnlockCountdownSec('Mythic', 0), 0);

  assert.equal(getGamePhaseInfo(95).phase, 'bloom');
  assert.equal(getGamePhaseInfo(95).passiveDewPerSec, 10);

  assert.equal(getGamePhaseInfo(185).phase, 'overgrowth');
  assert.equal(getGamePhaseInfo(185).passiveDewPerSec, 15);
});

test('Separate placement caps (15 Defenders, 2 Farms, Summoners 5 base -> +1/min -> +1/30s at 5:00) & +25% cost', () => {
  assert.equal(computeTowerPlacementCost(60, 0), 60);
  assert.equal(computeTowerPlacementCost(60, 1), 75);
  assert.equal(computeTowerPlacementCost(60, 2), 90);

  // Summoner cap progression
  assert.equal(getMaxSummonerCap(0), 5);
  assert.equal(getMaxSummonerCap(59), 5);
  assert.equal(getMaxSummonerCap(60), 6);
  assert.equal(getMaxSummonerCap(180), 8);
  assert.equal(getMaxSummonerCap(299), 9);
  assert.equal(getMaxSummonerCap(300), 10); // 5:00 mark
  assert.equal(getMaxSummonerCap(330), 11); // +30s
  assert.equal(getMaxSummonerCap(360), 12); // +30s
  assert.equal(getNextSummonerIncreaseCountdownSec(15), 45);
  assert.equal(getNextSummonerIncreaseCountdownSec(310), 20);

  // Separate placement limits: 5 summoners does NOT block placing Defenders up to 15
  assert.equal(canPlaceMoreTowers({ total: 2, farm: 2, summoner: 0, plant: 0 }, 'farm', 0).allowed, false);
  assert.equal(canPlaceMoreTowers({ total: 5, farm: 0, summoner: 5, plant: 0 }, 'summoner', 0).allowed, false);
  assert.equal(canPlaceMoreTowers({ total: 5, farm: 0, summoner: 5, plant: 0 }, 'summoner', 60).allowed, true);
  assert.equal(canPlaceMoreTowers({ total: 20, farm: 2, summoner: 5, plant: 13 }, 'plant', 0).allowed, true);
  assert.equal(canPlaceMoreTowers({ total: 22, farm: 2, summoner: 5, plant: 15 }, 'plant', 0).allowed, false);
});

test('Free turf placement rejects dirt paths, Mother Tree, and overlaps, while detecting fertile soil', () => {
  // On P1 dirt path segment (640,360)->(548,215) midpoint ~ (594, 287)
  const onPath = isValidTurfPosition('sunlit_meadow', 1, 594, 287, []);
  assert.equal(onPath.valid, false);

  // Too close to P1 Mother Tree
  const nearTree = isValidTurfPosition('sunlit_meadow', 1, 95, 360, []);
  assert.equal(nearTree.valid, false);

  // Inside fertile zone (280, 175)
  const inFertile = isValidTurfPosition('sunlit_meadow', 1, 280, 175, []);
  assert.equal(inFertile.valid, true);
  assert.equal(inFertile.isFertile, true);

  // Blocked by existing neighbor within 44px
  const blockedByTower = isValidTurfPosition('sunlit_meadow', 1, 295, 180, [{ x: 280, y: 175 }]);
  assert.equal(blockedByTower.valid, false);
});

test('Upgrades (Lv 1-5), 75% sell refund, Fertile +15% bonus & star scaling', () => {
  assert.equal(computeUpgradeCost(100, 1), 100);
  assert.equal(computeUpgradeCost(100, 5), null);
  assert.equal(computeLevelMultiplier(3).powerMult, 1.48);
  assert.equal(computeSellRefund(200), 150);

  assert.equal(computeTileBonus('sunlit_meadow', true, 'plant').attackSpeedMult, 1.15);
  assert.equal(computeTileBonus('sunlit_meadow', true, 'farm').dewYieldMult, 1.15);
  assert.ok(Math.abs(applyStarScaling(100, 5) - 140) < 0.001);
});

test('Strict Admin email gate restricts Admin Panel strictly to 2 authorized emails', () => {
  assert.equal(isAuthorizedAdminEmail('sullenshades@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('MARLONSVERANO777@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('guest@local.arena'), false);
  assert.equal(isAuthorizedAdminEmail('random@example.com'), false);

  assert.equal(isAuthorizedAdminProfile({ email: 'sullenshades@gmail.com', isGuest: false }), true);
  assert.equal(isAuthorizedAdminProfile({ email: 'sullenshades@gmail.com', isGuest: true }), false);
});

test('Bypass rule, Mother Tree win condition & 10x Unit/Trait Gacha pity', () => {
  assert.deepEqual(checkBugBypass(1, 2), { canCollide: false, damage: 0 });
  assert.equal(checkMotherTreeVictory(900, 0), 1);
  assert.equal(checkMotherTreeVictory(0, 600), 2);
  const res = performGachaPull(10, {}, () => 0.05);
  assert.equal(res.results.length, 10);
  assert.notEqual(res.results[9].unit.rarity, 'Common');

  assert.equal(TRAITS.length, 15);
  const traitRes = performTraitGachaPull(10, {}, () => 0.05);
  assert.equal(traitRes.results.length, 10);
  assert.notEqual(traitRes.results[9].trait.rarity, 'Common');
  assert.ok(Math.abs(computeTraitPotencyMult(5) - 1.4) < 0.001);
});

test('Defeating AI Bot grants ~5,000 Nectar reward', () => {
  assert.equal(computeMatchNectarReward(true, 'ai', 'easy'), 4500);
  assert.equal(computeMatchNectarReward(true, 'ai', 'normal'), 5000);
  assert.equal(computeMatchNectarReward(true, 'ai', 'nightmare'), 6000);
  assert.equal(computeMatchNectarReward(false, 'ai', 'normal'), 1000);
});
