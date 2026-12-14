import * as THREE from 'three';
import { BugTemplate, MapId, UnitDef } from '../../types/game';
import { SharedThreeAssets } from './materials';

const colorMatCache = new Map<string, THREE.MeshStandardMaterial>();

export function getToyMaterial(
  hex: string,
  opts?: { emissive?: number; metalness?: number; roughness?: number }
): THREE.MeshStandardMaterial {
  const key = `${hex}_${opts?.emissive ?? 0}_${opts?.metalness ?? 0.1}_${opts?.roughness ?? 0.45}`;
  let m = colorMatCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      emissive: opts?.emissive ? new THREE.Color(hex) : new THREE.Color(0x000000),
      emissiveIntensity: opts?.emissive ?? 0,
      roughness: opts?.roughness ?? 0.45,
      metalness: opts?.metalness ?? 0.1,
    });
    colorMatCache.set(key, m);
  }
  return m;
}

function addPart(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Stylized 3D Mother Tree (Sunlit Oak for P1, Crystal Spirit Tree for P2)
 */
export function buildMotherTreeMesh(
  owner: 1 | 2,
  mapId: MapId,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const isCavern = mapId === 'twilight_cavern';
  const leafHex =
    owner === 1
      ? isCavern
        ? '#10B981'
        : '#22C55E'
      : isCavern
      ? '#7C3AED'
      : '#0EA5E9';
  const accentHex = owner === 1 ? '#FBBF24' : '#38BDF8';
  const leafMat = getToyMaterial(leafHex, { emissive: 0.12, roughness: 0.52 });
  const leafLightMat = getToyMaterial(owner === 1 ? '#4ADE80' : '#A78BFA', {
    emissive: 0.14,
    roughness: 0.48,
  });
  const gemMat = getToyMaterial(accentHex, { emissive: 0.55, roughness: 0.2, metalness: 0.3 });

  // Ground stone ring
  addPart(root, assets.geo.cyl1, assets.mat.stone, [0, 0.08, 0], [1.48, 0.16, 1.48]);
  addPart(
    root,
    assets.geo.ringThin,
    owner === 1 ? assets.mat.p1BaseRing : assets.mat.p2BaseRing,
    [0, 0.17, 0],
    [1.62, 1.62, 1],
    [-Math.PI / 2, 0, 0]
  );

  // Root flares & trunk
  addPart(root, assets.geo.cyl1, assets.mat.darkWood, [0, 0.95, 0], [0.46, 1.9, 0.46]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.3;
    addPart(
      root,
      assets.geo.box1,
      assets.mat.darkWood,
      [Math.cos(a) * 0.52, 0.26, Math.sin(a) * 0.52],
      [0.32, 0.45, 0.62],
      [0.2, -a, 0]
    );
  }

  // Tiered stylized spherical canopy
  const canopyGroup = new THREE.Group();
  addPart(canopyGroup, assets.geo.sphere1, leafMat, [0, 2.25, 0], [1.28, 1.05, 1.28]);
  addPart(canopyGroup, assets.geo.sphere1, leafLightMat, [-0.68, 2.0, 0.42], [0.85, 0.78, 0.85]);
  addPart(canopyGroup, assets.geo.sphere1, leafLightMat, [0.68, 2.02, -0.35], [0.88, 0.78, 0.88]);
  addPart(canopyGroup, assets.geo.sphere1, leafMat, [0.15, 2.95, 0.1], [0.82, 0.74, 0.82]);

  // Glowing blossoms / crystals on canopy
  const gem = addPart(canopyGroup, assets.geo.octa1, gemMat, [0, 3.85, 0], [0.34, 0.52, 0.34]);
  addPart(canopyGroup, assets.geo.sphere1, gemMat, [-0.85, 2.35, 0.65], [0.18, 0.18, 0.18]);
  addPart(canopyGroup, assets.geo.sphere1, gemMat, [0.85, 2.25, 0.55], [0.18, 0.18, 0.18]);
  root.add(canopyGroup);
  root.userData.canopy = canopyGroup;
  root.userData.crownGem = gem;
  return root;
}

/**
 * Procedural 3D Models for ALL 40 Units (Farms 1-2, Plants 3-20, Summoners 21-40)
 * + Level 1-5 visual trim/crown evolution!
 */
export function buildTowerMesh(
  unit: UnitDef,
  owner: 1 | 2,
  level: number,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const bodyMat = getToyMaterial(unit.color, { emissive: 0.1, roughness: 0.42 });
  const glowMat = getToyMaterial(unit.glowColor, { emissive: 0.52, roughness: 0.25 });
  const stemMat = getToyMaterial('#15803D', { roughness: 0.55 });
  const hiveMat = getToyMaterial('#78350F', { roughness: 0.78 });

  // Owner turf ring & soil base pedestal
  addPart(
    root,
    assets.geo.ringThin,
    owner === 1 ? assets.mat.p1BaseRing : assets.mat.p2BaseRing,
    [0, 0.03, 0],
    [0.64, 0.64, 1],
    [-Math.PI / 2, 0, 0]
  );
  addPart(
    root,
    assets.geo.cyl1,
    unit.category === 'summoner' ? hiveMat : assets.mat.soil,
    [0, 0.1, 0],
    [0.54, 0.2, 0.54]
  );

  // Turret / animated top head group
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0);
  root.add(head);
  root.userData.head = head;

  if (unit.category === 'farm') {
    if (unit.id === 1) {
      // #1 Sunpetal Sprout Farm: pot + thick stem + large golden sun blossom + floating orbs
      addPart(head, assets.geo.cyl1, stemMat, [0, 0.26, 0], [0.12, 0.5, 0.12]);
      addPart(head, assets.geo.sphere1, assets.mat.goldTrim, [0, 0.58, 0], [0.24, 0.18, 0.24]);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        addPart(
          head,
          assets.geo.box1,
          bodyMat,
          [Math.cos(a) * 0.28, 0.58, Math.sin(a) * 0.28],
          [0.18, 0.06, 0.12],
          [0, -a, 0]
        );
      }
      addPart(head, assets.geo.octa1, glowMat, [0, 0.92, 0], [0.14, 0.22, 0.14]);
    } else {
      // #2 Dewdrop Crystal Greenhouse: glass dome + cyan reactor crystal
      addPart(head, assets.geo.cyl1, assets.mat.stone, [0, 0.08, 0], [0.46, 0.16, 0.46]);
      addPart(head, assets.geo.sphere1, assets.mat.glassDome, [0, 0.24, 0], [0.44, 0.46, 0.44]);
      addPart(head, assets.geo.octa1, glowMat, [0, 0.36, 0], [0.2, 0.34, 0.2]);
      addPart(head, assets.geo.torus1, assets.mat.crystalTrim, [0, 0.18, 0], [0.46, 0.46, 0.46], [Math.PI / 2, 0, 0]);
    }
  } else if (unit.category === 'plant') {
    // Common stem/leaf anchor
    addPart(head, assets.geo.cyl1, stemMat, [0, 0.24, 0], [0.11, 0.48, 0.11]);
    addPart(head, assets.geo.box1, stemMat, [-0.18, 0.12, 0], [0.28, 0.06, 0.14], [0, 0, 0.3]);
    addPart(head, assets.geo.box1, stemMat, [0.18, 0.12, 0], [0.28, 0.06, 0.14], [0, 0, -0.3]);

    switch (unit.id) {
      case 3: // Peashooter Sprout
        addPart(head, assets.geo.sphere1, bodyMat, [0, 0.56, 0], [0.25, 0.23, 0.26]);
        addPart(head, assets.geo.cyl1, bodyMat, [0.25, 0.56, 0], [0.11, 0.32, 0.11], [0, 0, Math.PI / 2]);
        addPart(head, assets.geo.torus1, glowMat, [0.4, 0.56, 0], [0.11, 0.11, 0.11], [0, Math.PI / 2, 0]);
        break;
      case 4: // Thorn Bramble
        addPart(head, assets.geo.icosa1, bodyMat, [0, 0.44, 0], [0.34, 0.32, 0.34]);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI * 2) / 6;
          addPart(head, assets.geo.cone1, glowMat, [Math.cos(a) * 0.34, 0.44, Math.sin(a) * 0.34], [0.09, 0.28, 0.09], [0, 0, -Math.PI / 2]);
        }
        break;
      case 5: // Clover Dart-Shooter
        addPart(head, assets.geo.cyl1, bodyMat, [0.1, 0.56, 0], [0.13, 0.42, 0.13], [0, 0, Math.PI / 2.6]);
        addPart(head, assets.geo.sphere1, glowMat, [-0.12, 0.5, 0.14], [0.14, 0.14, 0.14]);
        addPart(head, assets.geo.sphere1, glowMat, [-0.12, 0.5, -0.14], [0.14, 0.14, 0.14]);
        break;
      case 6: // Pebble Moss-Catapult
        addPart(head, assets.geo.box1, assets.mat.wood, [0, 0.25, 0], [0.46, 0.14, 0.34]);
        addPart(head, assets.geo.box1, assets.mat.wood, [0, 0.46, 0], [0.1, 0.42, 0.1], [0, 0, -0.4]);
        addPart(head, assets.geo.icosa1, bodyMat, [0.12, 0.65, 0], [0.22, 0.2, 0.22]);
        break;
      case 7: // Dandelion Flak Cannon
        addPart(head, assets.geo.sphere1, glowMat, [0, 0.6, 0], [0.34, 0.34, 0.34]);
        addPart(head, assets.geo.cyl1, assets.mat.stone, [0.18, 0.66, 0], [0.1, 0.38, 0.1], [0, 0, Math.PI / 3]);
        break;
      case 8: // Thumper Mandrake
        addPart(head, assets.geo.sphere1, bodyMat, [0, 0.36, 0], [0.34, 0.3, 0.34]);
        addPart(head, assets.geo.box1, assets.mat.goldTrim, [0, 0.14, 0], [0.56, 0.14, 0.56]);
        addPart(head, assets.geo.cone1, stemMat, [0, 0.72, 0], [0.24, 0.32, 0.24]);
        break;
      case 9: // Pitcher Acid-Trap
        addPart(head, assets.geo.cyl1, bodyMat, [0, 0.45, 0], [0.28, 0.46, 0.24]);
        addPart(head, assets.geo.torus1, glowMat, [0, 0.68, 0], [0.24, 0.24, 0.24], [Math.PI / 2, 0, 0]);
        addPart(head, assets.geo.sphere1, glowMat, [0, 0.62, 0], [0.19, 0.12, 0.19]);
        break;
      case 10: // Cactus Needle-Gatling
        addPart(head, assets.geo.capsule1, bodyMat, [0, 0.45, 0], [0.4, 0.52, 0.4]);
        addPart(head, assets.geo.cyl1, assets.mat.stone, [0.22, 0.55, 0.08], [0.06, 0.38, 0.06], [0, 0, Math.PI / 2]);
        addPart(head, assets.geo.cyl1, assets.mat.stone, [0.22, 0.55, -0.08], [0.06, 0.38, 0.06], [0, 0, Math.PI / 2]);
        break;
      case 11: // Mushroom Spore-Mortar
        addPart(head, assets.geo.cyl1, assets.mat.whiteFence, [0, 0.32, 0], [0.16, 0.36, 0.16]);
        addPart(head, assets.geo.sphere1, bodyMat, [0, 0.54, 0], [0.42, 0.24, 0.42]);
        addPart(head, assets.geo.sphere1, glowMat, [0.16, 0.65, 0.12], [0.1, 0.08, 0.1]);
        addPart(head, assets.geo.sphere1, glowMat, [-0.15, 0.64, -0.14], [0.09, 0.08, 0.09]);
        break;
      case 12: // Bamboo Railgun
        addPart(head, assets.geo.cyl1, stemMat, [0, 0.38, 0], [0.14, 0.64, 0.14]);
        addPart(head, assets.geo.box1, bodyMat, [0.18, 0.64, 0], [0.68, 0.14, 0.18]);
        addPart(head, assets.geo.torus1, glowMat, [0.28, 0.64, 0], [0.15, 0.15, 0.15], [0, Math.PI / 2, 0]);
        break;
      case 13: // Quake-Root Oak
        addPart(head, assets.geo.cyl1, assets.mat.darkWood, [0, 0.38, 0], [0.26, 0.68, 0.26]);
        addPart(head, assets.geo.sphere1, bodyMat, [0, 0.78, 0], [0.42, 0.32, 0.42]);
        addPart(head, assets.geo.cone1, glowMat, [0.34, 0.18, 0.2], [0.1, 0.34, 0.1]);
        addPart(head, assets.geo.cone1, glowMat, [-0.34, 0.18, -0.2], [0.1, 0.34, 0.1]);
        break;
      case 14: // Snapdragon Inferno
        addPart(head, assets.geo.cone1, bodyMat, [0.12, 0.56, 0], [0.22, 0.48, 0.22], [0, 0, -Math.PI / 2]);
        addPart(head, assets.geo.octa1, glowMat, [0.36, 0.56, 0], [0.14, 0.14, 0.14]);
        break;
      case 15: // Lotus Prism Tower
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI * 2) / 6;
          addPart(head, assets.geo.cone1, bodyMat, [Math.cos(a) * 0.22, 0.42, Math.sin(a) * 0.22], [0.14, 0.34, 0.14], [0, 0, Math.cos(a) * 0.4]);
        }
        addPart(head, assets.geo.octa1, glowMat, [0, 0.72, 0], [0.2, 0.3, 0.2]);
        break;
      case 16: // Venus Void-Snapper
        addPart(head, assets.geo.sphere1, bodyMat, [0.06, 0.58, 0], [0.3, 0.24, 0.32]);
        addPart(head, assets.geo.cone1, glowMat, [0.22, 0.68, 0], [0.16, 0.22, 0.22], [0, 0, -Math.PI / 3]);
        break;
      case 17: // Tectonic Bonsai
        addPart(head, assets.geo.cyl1, assets.mat.darkWood, [0, 0.34, 0], [0.2, 0.55, 0.2]);
        addPart(head, assets.geo.icosa1, bodyMat, [0, 0.66, 0], [0.34, 0.24, 0.34]);
        addPart(head, assets.geo.icosa1, glowMat, [0.3, 0.85, 0.2], [0.14, 0.14, 0.14]);
        break;
      case 18: // Orchid Tesla Coil
        addPart(head, assets.geo.cyl1, assets.mat.stone, [0, 0.44, 0], [0.14, 0.7, 0.14]);
        addPart(head, assets.geo.torus1, glowMat, [0, 0.66, 0], [0.28, 0.28, 0.28], [Math.PI / 2, 0, 0]);
        addPart(head, assets.geo.sphere1, bodyMat, [0, 0.86, 0], [0.18, 0.18, 0.18]);
        break;
      case 19: // Solar Helios Sunflower
        addPart(head, assets.geo.cyl1, assets.mat.goldTrim, [0, 0.46, 0], [0.16, 0.72, 0.16]);
        addPart(head, assets.geo.sphere1, glowMat, [0, 0.9, 0], [0.28, 0.28, 0.28]);
        addPart(head, assets.geo.torus1, bodyMat, [0, 0.9, 0], [0.4, 0.4, 0.4], [Math.PI / 4, 0, 0]);
        break;
      case 20: // World-Tree Yggdrasil Sapling
      default:
        addPart(head, assets.geo.cyl1, assets.mat.darkWood, [0, 0.42, 0], [0.22, 0.72, 0.22]);
        addPart(head, assets.geo.sphere1, bodyMat, [0, 0.82, 0], [0.42, 0.34, 0.42]);
        addPart(head, assets.geo.octa1, glowMat, [0, 1.24, 0], [0.2, 0.3, 0.2]);
        addPart(head, assets.geo.torus1, assets.mat.goldTrim, [0, 0.56, 0], [0.38, 0.38, 0.38], [Math.PI / 2, 0, 0]);
        break;
    }
  } else {
    // === 20 BUG SUMMONER HIVES / NESTS / CITADELS (21-40) ===
    const bugLayer = unit.bug?.layer || 'ground';
    if (bugLayer === 'underground') {
      // Burrow mound + glowing tunnel crystal
      addPart(head, assets.geo.sphere1, hiveMat, [0, 0.15, 0], [0.48, 0.26, 0.48]);
      addPart(head, assets.geo.torus1, bodyMat, [0, 0.26, 0], [0.28, 0.28, 0.28], [Math.PI / 2, 0, 0]);
      addPart(head, assets.geo.octa1, glowMat, [0.26, 0.36, 0], [0.12, 0.22, 0.12]);
    } else if (bugLayer === 'airborne') {
      // Elevated Hive / Roost Spire
      addPart(head, assets.geo.cyl1, assets.mat.darkWood, [0, 0.3, 0], [0.14, 0.56, 0.14]);
      addPart(head, assets.geo.sphere1, bodyMat, [0, 0.62, 0], [0.34, 0.38, 0.34]);
      addPart(head, assets.geo.torus1, glowMat, [0, 0.62, 0], [0.38, 0.38, 0.38], [Math.PI / 2, 0, 0]);
    } else {
      // Ground Hive Mound / Barracks / Fortress
      addPart(head, assets.geo.cone1, bodyMat, [0, 0.34, 0], [0.44, 0.62, 0.44]);
      addPart(head, assets.geo.box1, glowMat, [0.22, 0.2, 0], [0.24, 0.22, 0.24]);
    }
    if (unit.bug?.isBoss) {
      addPart(head, assets.geo.octa1, assets.mat.goldTrim, [0, 0.96, 0], [0.2, 0.32, 0.2]);
      addPart(head, assets.geo.torus1, glowMat, [0, 0.5, 0], [0.5, 0.5, 0.5], [Math.PI / 2, 0, 0]);
    }
  }

  // Visual Level Evolution (Lv 2..5 adds golden/crystal rings & crown pips)
  const tierGroup = new THREE.Group();
  root.add(tierGroup);
  root.userData.tierGroup = tierGroup;
  applyTowerLevelVisuals(root, level, assets);

  return root;
}

export function applyTowerLevelVisuals(
  root: THREE.Group,
  level: number,
  assets: SharedThreeAssets
) {
  const tierGroup = root.userData.tierGroup as THREE.Group | undefined;
  if (!tierGroup) return;
  while (tierGroup.children.length > 0) {
    tierGroup.remove(tierGroup.children[0]);
  }
  const lv = Math.max(1, Math.min(5, Math.floor(level)));
  const s = 1 + (lv - 1) * 0.065;
  root.scale.set(s, s, s);

  if (lv >= 2) {
    addPart(
      tierGroup,
      assets.geo.torus1,
      lv >= 4 ? assets.mat.crystalTrim : assets.mat.goldTrim,
      [0, 0.22, 0],
      [0.48, 0.48, 0.48],
      [Math.PI / 2, 0, 0]
    );
  }
  if (lv >= 3) {
    for (let i = 0; i < lv - 1; i++) {
      const a = (i * Math.PI * 2) / (lv - 1);
      addPart(
        tierGroup,
        assets.geo.octa1,
        lv === 5 ? assets.mat.crystalTrim : assets.mat.goldTrim,
        [Math.cos(a) * 0.46, 0.36, Math.sin(a) * 0.46],
        [0.08, 0.14, 0.08]
      );
    }
  }
}

/**
 * Procedural 3D Models for ALL 19 Bug Shapes across Ground, Airborne & Underground layers!
 */
export function buildBugMesh(bug: BugTemplate, assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const baseScale = Math.max(0.55, bug.size / 14);
  const bodyMat = getToyMaterial(bug.color, { emissive: bug.isBoss ? 0.22 : 0.08, roughness: 0.38 });
  const accentMat = getToyMaterial(bug.accentColor, { emissive: 0.38, roughness: 0.25, metalness: 0.25 });

  // Ground contact shadow disc (stays fixed at ground y=0.03)
  const shadow = new THREE.Mesh(assets.geo.disc1, assets.mat.shadowDisc);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.03, 0);
  shadow.scale.setScalar(0.45 * baseScale);
  root.add(shadow);
  root.userData.shadow = shadow;

  // Sonar ring + dirt mound for Underground bugs
  const subGroup = new THREE.Group();
  addPart(subGroup, assets.geo.sphere1, assets.mat.soil, [0, 0.04, 0], [0.46 * baseScale, 0.2 * baseScale, 0.46 * baseScale]);
  addPart(subGroup, assets.geo.ringThin, assets.mat.sonarRing, [0, 0.05, 0], [0.72 * baseScale, 0.72 * baseScale, 1], [-Math.PI / 2, 0, 0]);
  subGroup.visible = bug.layer === 'underground';
  root.add(subGroup);
  root.userData.subGroup = subGroup;

  // Main articulated body container (elevated to y=2.15 when Airborne, y=0.2 when Ground, y=-0.16 when Underground)
  const body = new THREE.Group();
  body.scale.setScalar(baseScale);
  root.add(body);
  root.userData.body = body;

  const isFlying = bug.layer === 'airborne' || bug.hybridToLayer === 'airborne';
  const wingGroup = new THREE.Group();
  if (isFlying) {
    const wL = addPart(wingGroup, assets.geo.box1, assets.mat.wingTranslucent, [0, 0.14, 0.28], [0.22, 0.03, 0.56]);
    const wR = addPart(wingGroup, assets.geo.box1, assets.mat.wingTranslucent, [0, 0.14, -0.28], [0.22, 0.03, 0.56]);
    body.add(wingGroup);
    root.userData.wings = [wL, wR];
    wingGroup.visible = bug.layer === 'airborne';
    root.userData.wingGroup = wingGroup;
  }

  switch (bug.shape) {
    case 'worm':
    case 'wyrm_boss':
      for (let i = 0; i < 4; i++) {
        addPart(body, assets.geo.sphere1, i % 2 === 0 ? bodyMat : accentMat, [-i * 0.22 + 0.28, 0.16, 0], [0.22 - i * 0.02, 0.2, 0.22 - i * 0.02]);
      }
      if (bug.shape === 'wyrm_boss') {
        addPart(body, assets.geo.cone1, assets.mat.goldTrim, [0.48, 0.26, 0], [0.14, 0.34, 0.14], [0, 0, -Math.PI / 2]);
      }
      break;
    case 'pillbug':
      addPart(body, assets.geo.sphere1, bodyMat, [0, 0.22, 0], [0.34, 0.3, 0.3]);
      addPart(body, assets.geo.torus1, accentMat, [0, 0.22, 0], [0.32, 0.32, 0.32], [0, Math.PI / 2, 0]);
      break;
    case 'beetle':
    case 'bombardier':
    case 'stag_boss':
      addPart(body, assets.geo.sphere1, bodyMat, [-0.04, 0.24, 0], [0.42, 0.28, 0.34]);
      addPart(body, assets.geo.sphere1, accentMat, [0.32, 0.2, 0], [0.2, 0.18, 0.22]);
      addPart(body, assets.geo.cone1, accentMat, [0.5, 0.24, 0.11], [0.06, 0.28, 0.06], [0, 0, -Math.PI / 2]);
      addPart(body, assets.geo.cone1, accentMat, [0.5, 0.24, -0.11], [0.06, 0.28, 0.06], [0, 0, -Math.PI / 2]);
      break;
    case 'scorpion':
      addPart(body, assets.geo.box1, bodyMat, [0, 0.18, 0], [0.5, 0.22, 0.34]);
      addPart(body, assets.geo.sphere1, accentMat, [-0.32, 0.42, 0], [0.16, 0.22, 0.16]);
      addPart(body, assets.geo.box1, accentMat, [0.34, 0.18, 0.24], [0.24, 0.1, 0.12]);
      addPart(body, assets.geo.box1, accentMat, [0.34, 0.18, -0.24], [0.24, 0.1, 0.12]);
      break;
    case 'spider':
      addPart(body, assets.geo.sphere1, bodyMat, [-0.14, 0.22, 0], [0.26, 0.24, 0.26]);
      addPart(body, assets.geo.sphere1, accentMat, [0.16, 0.2, 0], [0.18, 0.16, 0.18]);
      for (let s = -1; s <= 1; s += 2) {
        for (let k = -1; k <= 1; k++) {
          addPart(body, assets.geo.box1, bodyMat, [k * 0.14, 0.14, s * 0.28], [0.05, 0.05, 0.28], [s * 0.4, 0, 0]);
        }
      }
      break;
    case 'moth':
    case 'dragonfly':
    case 'hornet':
    case 'wasp':
    case 'mosquito':
    case 'firefly':
    case 'cicada':
      addPart(body, assets.geo.capsule1, bodyMat, [0, 0.16, 0], [0.18, 0.34, 0.18], [0, 0, Math.PI / 2]);
      addPart(body, assets.geo.sphere1, accentMat, [0.26, 0.18, 0], [0.15, 0.15, 0.15]);
      if (bug.shape === 'firefly') {
        addPart(body, assets.geo.sphere1, accentMat, [-0.28, 0.16, 0], [0.16, 0.16, 0.16]);
      }
      break;
    default: // ant, termite, mole, mantis
      addPart(body, assets.geo.sphere1, bodyMat, [-0.18, 0.18, 0], [0.22, 0.2, 0.2]);
      addPart(body, assets.geo.sphere1, bodyMat, [0.04, 0.2, 0], [0.16, 0.16, 0.16]);
      addPart(body, assets.geo.sphere1, accentMat, [0.24, 0.22, 0], [0.18, 0.17, 0.18]);
      break;
  }

  return root;
}
