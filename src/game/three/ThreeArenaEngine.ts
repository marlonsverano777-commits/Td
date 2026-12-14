import * as THREE from 'three';
import { PET_MAP, TRAIT_MAP, UNIT_MAP, UNITS } from '../../data/roster';
import { soundEngine } from '../../audio/soundEngine';
import {
  AdminSettings,
  CameraMode,
  Difficulty,
  GameMode,
  GamePhaseId,
  HudSnapshot,
  InspectedTowerSnapshot,
  MapDef,
  MapId,
  MovementLayer,
  PetDef,
  TargetPriority,
  TowerCounts,
  TraitDef,
  UnitCategory,
  UnitDef,
} from '../../types/game';
import { MAPS } from '../maps';
import {
  applyStarScaling,
  canPlaceMoreTowers,
  canPlantHitLayer,
  checkMotherTreeVictory,
  computeEffectiveBugLayer,
  computeLevelMultiplier,
  computeSellRefund,
  computeTileBonus,
  computeTowerPlacementCost,
  computeTraitPotencyMult,
  computeUpgradeCost,
  getGamePhaseInfo,
  getMaxSummonerCap,
  getNextSummonerIncreaseCountdownSec,
  isValidTurfPosition,
} from '../rules';
import {
  createEnvironmentTexture,
  createSharedThreeAssets,
  detectSoftwareWebGL,
  SharedThreeAssets,
} from './materials';
import {
  applyTowerLevelVisuals,
  buildBugMesh,
  buildMotherTreeMesh,
  buildTowerMesh,
  getToyMaterial,
} from './models';

const WORLD_SCALE = 32 / 1280; // 0.025 -> 1280x720 logical space maps to 32x18 in Three.js XZ
const MAX_PARTICLES = 360;
const PRIORITY_ORDER: TargetPriority[] = ['FIRST', 'STRONG', 'CLOSE', 'AIR_SUB'];

export const to3DX = (x2d: number) => (x2d - 640) * WORLD_SCALE;
export const to3DZ = (y2d: number) => (y2d - 360) * WORLD_SCALE;
export const from3D = (x3d: number, z3d: number) => ({
  x: x3d / WORLD_SCALE + 640,
  y: z3d / WORLD_SCALE + 360,
});

export interface MatchConfig {
  mapId: MapId;
  mode: GameMode;
  difficulty: Difficulty;
  p1Deck: number[];
  p1UnitStars: Record<string, number>;
  p1PetId: string;
  p1TraitId?: string;
  p1TraitStar?: number;
}

interface PlacedTower {
  id: string;
  owner: 1 | 2;
  unitId: number;
  starLevel: number;
  towerLevel: number;
  priority: TargetPriority;
  totalSpent: number;
  x: number;
  y: number;
  isFertile: boolean;
  fireTimer: number;
  cycleTimer: number;
  healTimer: number;
  squash: number;
  aimAngle: number;
  mesh: THREE.Group;
}

interface ActiveBug {
  id: number;
  owner: 1 | 2;
  targetOwner: 1 | 2;
  unit: UnitDef;
  hp: number;
  maxHp: number;
  speed: number;
  treeDamage: number;
  bountyDew: number;
  baseLayer: MovementLayer;
  hybridToLayer?: MovementLayer;
  currentLayer: MovementLayer;
  path: { x: number; y: number }[];
  segIndex: number;
  segProgress: number;
  totalProgress: number;
  totalPathLen: number;
  x: number;
  y: number;
  weaveSeed: number;
  hitFlash: number;
  erupted: boolean;
  mesh: THREE.Group;
}

interface ActiveProjectile {
  active: boolean;
  owner: 1 | 2;
  x: number;
  y: number;
  zHeight: number;
  vx: number;
  vy: number;
  vz: number;
  targetBugId: number | null;
  targetX: number;
  targetY: number;
  damage: number;
  splashRadius: number;
  hitsLayers: MovementLayer[];
  color: string;
  kind: 'direct' | 'lob' | 'flak' | 'acid' | 'spore';
  life: number;
  lobDuration: number;
  lobProgress: number;
  lobStartX: number;
  lobStartY: number;
  mesh: THREE.Mesh;
}

interface ActiveParticle {
  active: boolean;
  x3: number;
  y3: number;
  z3: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  mesh: THREE.Mesh;
}

interface ActiveShockwave {
  active: boolean;
  life: number;
  maxLife: number;
  maxRadius3: number;
  mesh: THREE.Mesh;
}

interface ActiveBeam {
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

interface ActivePuddle {
  owner: 1 | 2;
  x: number;
  y: number;
  radius: number;
  dps: number;
  life: number;
  tickTimer: number;
  mesh: THREE.Mesh;
}

interface FloatingOverlayText {
  x3: number;
  y3: number;
  z3: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  isDewOrb?: boolean;
  isCrit?: boolean;
}

interface AmbientMote {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

export class ThreeArenaEngine {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: SharedThreeAssets;
  private envTex: THREE.Texture;
  private isSoftwareGl: boolean;

  private map: MapDef;
  private config: MatchConfig;
  private getAdminSettings: () => AdminSettings;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMatchEnd: (winner: 1 | 2, snapshot: HudSnapshot) => void;

  private p1Pet: PetDef;
  private p2Pet: PetDef;
  private p1Trait: TraitDef | null;
  private p1TraitMult = 1;
  private p1Kills = 0;
  private p1Hp: number;
  private p1MaxHp: number;
  private p2Hp: number;
  private p2MaxHp: number;
  private p1Dew = 120;
  private p2Dew = 120;
  private matchTime = 0;
  private winner: 1 | 2 | null = null;
  private p1DamageDealt = 0;
  private p1BugsSummoned = 0;
  private p1DewEarned = 0;

  private cooldownsP1: Record<number, number> = {};
  private cooldownsP2: Record<number, number> = {};
  private p2Deck: number[] = [1, 3, 5, 8, 21, 22];

  private towers: PlacedTower[] = [];
  private bugs: ActiveBug[] = [];
  private projectiles: ActiveProjectile[] = [];
  private particles: ActiveParticle[] = [];
  private shockwaves: ActiveShockwave[] = [];
  private beams: ActiveBeam[] = [];
  private puddles: ActivePuddle[] = [];
  private floatingTexts: FloatingOverlayText[] = [];
  private ambientMotes: AmbientMote[] = [];
  private fertileRings: THREE.Mesh[] = [];

  private nextBugId = 1;
  private nextTowerId = 1;
  private aiTimer = 2.0;
  private petRegenTimer = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private p1TreeFlash = 0;
  private p2TreeFlash = 0;
  private hudEmitAccum = 0;
  private lastPhase: GamePhaseId = 'sprout';

  private p1TreeMesh!: THREE.Group;
  private p2TreeMesh!: THREE.Group;
  private portalGroup!: THREE.Group;
  private previewGroup!: THREE.Group;
  private previewValidMesh!: THREE.Mesh;
  private previewRangeBorder!: THREE.Mesh;
  private previewRangeFill!: THREE.Mesh;
  private inspectRangeBorder!: THREE.Mesh;
  private inspectRangeFill!: THREE.Mesh;

  private selectedTowerId: string | null = null;
  private cameraMode: CameraMode = 'angled_25d';
  private currentCamPos = new THREE.Vector3(0, 20.5, 16.5);
  private currentFov = 38;
  private camLookAt = new THREE.Vector3(0, 0, 0.45);
  private raycaster = new THREE.Raycaster();
  private ndcVec = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _hitPoint = new THREE.Vector3();
  private _projVec = new THREE.Vector3();
  private _dirVec = new THREE.Vector3();

  private paused = false;
  private destroyed = false;
  private rafId = 0;
  private softTimerId: number | null = null;
  private lastTs = 0;

  constructor(
    container: HTMLElement,
    overlayCanvas: HTMLCanvasElement,
    config: MatchConfig,
    cameraMode: CameraMode,
    getAdminSettings: () => AdminSettings,
    onHudUpdate: (hud: HudSnapshot) => void,
    onMatchEnd: (winner: 1 | 2, snapshot: HudSnapshot) => void
  ) {
    this.container = container;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d')!;
    this.config = config;
    this.cameraMode = cameraMode;
    this.getAdminSettings = getAdminSettings;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;
    this.map = MAPS[config.mapId];

    this.p1Pet = PET_MAP[config.p1PetId] || PET_MAP.dewdrop_slime;
    this.p2Pet = PET_MAP.mini_bumblebee;
    this.p1Trait = config.p1TraitId ? TRAIT_MAP[config.p1TraitId] || null : null;
    this.p1TraitMult = computeTraitPotencyMult(config.p1TraitStar || 1);

    const traitTreeHp = Math.round((this.p1Trait?.treeMaxHpBonus || 0) * this.p1TraitMult);
    const traitStartDew = Math.round((this.p1Trait?.startingDewBonus || 0) * this.p1TraitMult);
    this.p1Dew = 120 + traitStartDew;
    this.p1MaxHp = this.map.treeMaxHp + this.p1Pet.treeMaxHpBonus + traitTreeHp;
    this.p2MaxHp = this.map.treeMaxHp;
    this.p1Hp = this.p1MaxHp;
    this.p2Hp = this.p2MaxHp;

    this.chooseAiDeck();

    // Probe Software WebGL before constructing final renderer
    const probeCanvas = document.createElement('canvas');
    const probeGl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareWebGL(probeGl as WebGLRenderingContext) : false;
    try {
      (probeGl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore cleanup errors on throwaway probe context
    }

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(200, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;

    this.scene = new THREE.Scene();
    const isCavern = this.map.id === 'twilight_cavern';
    const skyColor = isCavern ? 0x1e2246 : 0xedf6e5;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.Fog(skyColor, 34, 62);

    this.envTex = createEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(this.currentFov, w / h, 0.5, 110);
    this.applyImmediateCameraPose(w / h);

    this.assets = createSharedThreeAssets(this.isSoftwareGl);
    this.buildLights();
    this.buildArenaDiorama();
    this.buildPreviewAndInspectRings();
    this.initPools();

    this.resize();
    this.emitHud();
    this.render();
    soundEngine.setMusicScene('early');
    this.startLoop();
  }

  private chooseAiDeck() {
    if (this.config.difficulty === 'easy') {
      this.p2Deck = [1, 3, 5, 6, 21, 22];
    } else if (this.config.difficulty === 'normal') {
      this.p2Deck = [1, 5, 7, 8, 26, 28];
    } else {
      this.p2Deck = [2, 12, 13, 18, 36, 39];
    }
  }

  private getTargetCameraPose(aspect: number): { pos: THREE.Vector3; fov: number } {
    // Keep full 32x18 arena cleanly visible on narrow OR ultra-wide mobile viewports
    const aspectScale = aspect < 1.65 ? 1.65 / Math.max(1.0, aspect) : 1.0;
    if (this.cameraMode === 'top_2d') {
      return {
        pos: new THREE.Vector3(0, 30.5 * aspectScale, 6.2 * aspectScale),
        fov: 34,
      };
    }
    return {
      pos: new THREE.Vector3(0, 20.5 * aspectScale, 16.5 * aspectScale),
      fov: 38,
    };
  }

  private applyImmediateCameraPose(aspect: number) {
    const target = this.getTargetCameraPose(aspect);
    this.currentCamPos.copy(target.pos);
    this.currentFov = target.fov;
    this.camera.position.copy(this.currentCamPos);
    this.camera.fov = this.currentFov;
    this.camera.lookAt(this.camLookAt);
    this.camera.updateProjectionMatrix();
  }

  private buildLights() {
    const isCavern = this.map.id === 'twilight_cavern';
    const hemi = new THREE.HemisphereLight(
      isCavern ? 0xc4b5fd : 0xfffbeb,
      isCavern ? 0x1e1b4b : 0x65a30d,
      isCavern ? 0.85 : 0.95
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(isCavern ? 0xe0e7ff : 0xfff7ed, isCavern ? 1.25 : 1.55);
    sun.position.set(12, 26, 14);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -20;
      sun.shadow.camera.right = 20;
      sun.shadow.camera.top = 14;
      sun.shadow.camera.bottom = -14;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 55;
      sun.shadow.bias = -0.0005;
    }
    this.scene.add(sun);
  }

  private buildArenaDiorama() {
    const isCavern = this.map.id === 'twilight_cavern';

    // Thick stylized garden island slab
    const baseSlab = new THREE.Mesh(
      this.assets.geo.box1,
      isCavern ? this.assets.mat.stone : this.assets.mat.soil
    );
    baseSlab.scale.set(33.2, 1.4, 19.2);
    baseSlab.position.set(0, -0.75, 0);
    baseSlab.receiveShadow = true;
    this.scene.add(baseSlab);

    // Main Turf Surface
    const turf = new THREE.Mesh(
      this.assets.geo.box1,
      isCavern ? this.assets.mat.turfCavern : this.assets.mat.turfMeadow
    );
    turf.scale.set(32.4, 0.2, 18.4);
    turf.position.set(0, -0.1, 0);
    turf.receiveShadow = true;
    this.scene.add(turf);

    // Center divider fence/line
    const midLine = new THREE.Mesh(
      this.assets.geo.box1,
      getToyMaterial(isCavern ? '#6366F1' : '#FFFFFF', { emissive: 0.2 })
    );
    midLine.scale.set(0.12, 0.04, 18.0);
    midLine.position.set(0, 0.02, 0);
    this.scene.add(midLine);

    // Dirt / Crystal Paths (3D raised bevelled track segments)
    const addPathList = (ptsList: { x: number; y: number }[][], isSubBridge = false) => {
      const mat = isSubBridge
        ? getToyMaterial('#6D28D9', { emissive: 0.3 })
        : isCavern
        ? this.assets.mat.pathCavern
        : this.assets.mat.pathMeadow;

      for (const pts of ptsList) {
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = to3DX(pts[i].x);
          const az = to3DZ(pts[i].y);
          const bx = to3DX(pts[i + 1].x);
          const bz = to3DZ(pts[i + 1].y);
          const dx = bx - ax;
          const dz = bz - az;
          const len = Math.hypot(dx, dz);
          const seg = new THREE.Mesh(this.assets.geo.box1, mat);
          seg.scale.set(len + 1.0, isSubBridge ? 0.04 : 0.08, isSubBridge ? 0.9 : 1.55);
          seg.position.set((ax + bx) / 2, isSubBridge ? 0.01 : 0.02, (az + bz) / 2);
          seg.rotation.y = -Math.atan2(dz, dx);
          seg.receiveShadow = true;
          this.scene.add(seg);
        }
      }
    };

    addPathList([this.map.p1DefensePaths.upper, this.map.p1DefensePaths.lower]);
    addPathList([this.map.p2DefensePaths.upper, this.map.p2DefensePaths.lower]);
    if (isCavern) {
      addPathList([this.map.p1DefensePaths.underground, this.map.p2DefensePaths.underground], true);
    }

    // Stylized glowing stepping stones / chevrons along main paths for instant flow clarity
    const markerMat = getToyMaterial(isCavern ? '#7C3AED' : '#D97706', { emissive: 0.28, roughness: 0.5 });
    for (const pts of [this.map.p1DefensePaths.upper, this.map.p2DefensePaths.upper]) {
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = to3DX(pts[i].x);
        const az = to3DZ(pts[i].y);
        const bx = to3DX(pts[i + 1].x);
        const bz = to3DZ(pts[i + 1].y);
        const ang = -Math.atan2(bz - az, bx - ax);
        for (const t of [0.33, 0.67]) {
          const stone = new THREE.Mesh(this.assets.geo.box1, markerMat);
          stone.scale.set(0.32, 0.03, 0.56);
          stone.position.set(ax + (bx - ax) * t, 0.065, az + (bz - az) * t);
          stone.rotation.y = ang;
          this.scene.add(stone);
        }
      }
    }

    // Fertile Soil Zones on Sunlit Meadow
    for (const z of this.map.fertileZones) {
      const r3 = z.radius * WORLD_SCALE;
      const disc = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.fertileGlow);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(to3DX(z.x), 0.026, to3DZ(z.y));
      disc.scale.setScalar(r3);
      this.scene.add(disc);

      const border = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.goldTrim);
      border.rotation.x = -Math.PI / 2;
      border.position.set(to3DX(z.x), 0.032, to3DZ(z.y));
      border.scale.setScalar(r3);
      this.scene.add(border);
      this.fertileRings.push(border);
    }

    // Wooden Picket Fence / Crystal Pillars along top & bottom edges
    for (let i = -14; i <= 14; i += 2) {
      for (const zEdge of [-8.85, 8.85]) {
        const post = new THREE.Mesh(
          isCavern ? this.assets.geo.octa1 : this.assets.geo.box1,
          isCavern ? this.assets.mat.crystalTrim : this.assets.mat.whiteFence
        );
        post.scale.set(isCavern ? 0.25 : 0.22, isCavern ? 0.55 : 0.6, isCavern ? 0.25 : 0.22);
        post.position.set(i, 0.3, zEdge);
        post.castShadow = true;
        this.scene.add(post);
      }
    }

    // Stylized Flower Tufts / Crystals around corners
    const flowerColors = isCavern ? ['#38BDF8', '#A855F7', '#F472B6'] : ['#FBBF24', '#F472B6', '#FFFFFF'];
    for (let i = 0; i < 18; i++) {
      const fx = ((i * 193) % 28) - 14;
      const fz = i % 2 === 0 ? -8.1 : 8.1;
      const fm = getToyMaterial(flowerColors[i % flowerColors.length], { emissive: 0.25 });
      const tuft = new THREE.Mesh(this.assets.geo.sphere1, fm);
      tuft.scale.set(0.24, 0.2, 0.24);
      tuft.position.set(fx, 0.12, fz);
      this.scene.add(tuft);
    }

    // Drifting ambient pollen / cavern bioluminescent motes
    const moteMat = getToyMaterial(isCavern ? '#7DD3FC' : '#FEF08A', { emissive: 0.85, roughness: 0.2 });
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(this.assets.geo.octa1, moteMat);
      const bx = ((i * 211) % 26) - 13;
      const by = 0.8 + (i % 5) * 0.45;
      const bz = ((i * 137) % 14) - 7;
      m.scale.setScalar(0.08 + (i % 3) * 0.025);
      m.position.set(bx, by, bz);
      this.scene.add(m);
      this.ambientMotes.push({
        mesh: m,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        phase: i * 0.7,
        speed: 0.8 + (i % 4) * 0.35,
      });
    }

    // Center Hive Rift Portal
    this.portalGroup = new THREE.Group();
    const portalRing = new THREE.Mesh(
      this.assets.geo.torus1,
      getToyMaterial('#A855F7', { emissive: 0.65 })
    );
    portalRing.rotation.x = Math.PI / 2;
    portalRing.scale.setScalar(0.95);
    const portalCore = new THREE.Mesh(
      this.assets.geo.octa1,
      getToyMaterial('#38BDF8', { emissive: 0.8 })
    );
    portalCore.position.y = 0.55;
    portalCore.scale.set(0.32, 0.52, 0.32);
    this.portalGroup.add(portalRing, portalCore);
    this.portalGroup.position.set(0, 0.08, 0);
    this.scene.add(this.portalGroup);

    // Mother Trees
    this.p1TreeMesh = buildMotherTreeMesh(1, this.map.id, this.assets);
    this.p1TreeMesh.position.set(to3DX(this.map.p1TreePos.x), 0, to3DZ(this.map.p1TreePos.y));
    this.scene.add(this.p1TreeMesh);

    this.p2TreeMesh = buildMotherTreeMesh(2, this.map.id, this.assets);
    this.p2TreeMesh.position.set(to3DX(this.map.p2TreePos.x), 0, to3DZ(this.map.p2TreePos.y));
    this.scene.add(this.p2TreeMesh);
  }

  private buildPreviewAndInspectRings() {
    this.previewGroup = new THREE.Group();
    this.previewGroup.visible = false;

    this.previewValidMesh = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.validRing);
    this.previewValidMesh.rotation.x = -Math.PI / 2;
    this.previewValidMesh.position.y = 0.05;
    this.previewValidMesh.scale.setScalar(0.75);
    this.previewGroup.add(this.previewValidMesh);

    this.previewRangeFill = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.rangeFill);
    this.previewRangeFill.rotation.x = -Math.PI / 2;
    this.previewRangeFill.position.y = 0.04;
    this.previewGroup.add(this.previewRangeFill);

    this.previewRangeBorder = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.rangeBorder);
    this.previewRangeBorder.rotation.x = -Math.PI / 2;
    this.previewRangeBorder.position.y = 0.045;
    this.previewGroup.add(this.previewRangeBorder);

    this.scene.add(this.previewGroup);

    this.inspectRangeFill = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.rangeFill);
    this.inspectRangeFill.rotation.x = -Math.PI / 2;
    this.inspectRangeFill.position.y = 0.042;
    this.inspectRangeFill.visible = false;
    this.scene.add(this.inspectRangeFill);

    this.inspectRangeBorder = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.rangeBorder);
    this.inspectRangeBorder.rotation.x = -Math.PI / 2;
    this.inspectRangeBorder.position.y = 0.048;
    this.inspectRangeBorder.visible = false;
    this.scene.add(this.inspectRangeBorder);
  }

  private initPools() {
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(this.assets.geo.sphere1, getToyMaterial('#22C55E', { emissive: 0.4 }));
      m.visible = false;
      this.scene.add(m);
      this.projectiles.push({
        active: false,
        owner: 1,
        x: 0,
        y: 0,
        zHeight: 0.5,
        vx: 0,
        vy: 0,
        vz: 0,
        targetBugId: null,
        targetX: 0,
        targetY: 0,
        damage: 0,
        splashRadius: 0,
        hitsLayers: ['ground'],
        color: '#22C55E',
        kind: 'direct',
        life: 0,
        lobDuration: 0.5,
        lobProgress: 0,
        lobStartX: 0,
        lobStartY: 0,
        mesh: m,
      });
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const m = new THREE.Mesh(this.assets.geo.box1, getToyMaterial('#FBBF24', { emissive: 0.5 }));
      m.visible = false;
      this.scene.add(m);
      this.particles.push({
        active: false,
        x3: 0,
        y3: 0,
        z3: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0.12,
        mesh: m,
      });
    }

    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.sonarRing.clone());
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.shockwaves.push({ active: false, life: 0, maxLife: 0.5, maxRadius3: 3, mesh: m });
    }
  }

  // === PUBLIC CONTROLS ===

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (this.paused) this.render();
  }

  public setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      soundEngine.setMusicScene('silent');
    } else {
      this.lastTs = performance.now();
      const phase = getGamePhaseInfo(this.matchTime).phase;
      soundEngine.setMusicScene(phase === 'sprout' ? 'early' : phase === 'bloom' ? 'mid' : 'late');
    }
  }

  public resize() {
    if (this.destroyed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(200, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;
    if (this.paused) this.render();
  }

  public screenToWorld2D(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndcVec, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this._hitPoint);
    if (!hit) return null;
    return from3D(hit.x, hit.z);
  }

  public previewPlacement(unitId: number | null, clientX: number | null, clientY: number | null) {
    if (!unitId || clientX === null || clientY === null || this.winner) {
      this.previewGroup.visible = false;
      return;
    }
    const unit = UNIT_MAP[unitId];
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!unit || !pt) {
      this.previewGroup.visible = false;
      return;
    }

    const p1Towers = this.towers.filter((t) => t.owner === 1);
    const posCheck = isValidTurfPosition(this.map.id, 1, pt.x, pt.y, p1Towers);
    const counts = this.getTowerCounts(1);
    const capCheck = canPlaceMoreTowers(counts, unit.category, this.matchTime);
    const sameCount = p1Towers.filter((t) => t.unitId === unit.id).length;
    const cost = computeTowerPlacementCost(unit.cost, sameCount);
    const valid = posCheck.valid && capCheck.allowed && this.p1Dew >= cost;

    this.previewGroup.visible = true;
    this.previewGroup.position.set(to3DX(pt.x), 0, to3DZ(pt.y));
    this.previewValidMesh.material = valid ? this.assets.mat.validRing : this.assets.mat.invalidRing;

    const showRange = unit.category === 'plant' && (unit.range || 0) > 0;
    this.previewRangeFill.visible = showRange;
    this.previewRangeBorder.visible = showRange;
    if (showRange && unit.range) {
      const rangeBonus = 1 + (this.p1Trait?.plantRangeBonus || 0) * this.p1TraitMult;
      const r3 = unit.range * rangeBonus * WORLD_SCALE;
      this.previewRangeFill.scale.setScalar(r3);
      this.previewRangeBorder.scale.setScalar(r3);
    }
  }

  public clearPreview() {
    this.previewGroup.visible = false;
  }

  public handleTapAtScreenPoint(
    clientX: number,
    clientY: number,
    selectedUnitId: number | null
  ): { action: 'placed' | 'inspected' | 'cleared' | 'blocked'; message?: string } {
    if (this.winner) return { action: 'blocked' };
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) return { action: 'blocked' };

    // 1. Check if tapping an existing P1 tower first
    let nearest: PlacedTower | null = null;
    let minD = 38;
    for (const t of this.towers) {
      if (t.owner !== 1) continue;
      const d = Math.hypot(t.x - pt.x, t.y - pt.y);
      if (d < minD) {
        minD = d;
        nearest = t;
      }
    }
    if (nearest) {
      this.selectedTowerId = nearest.id;
      this.syncInspectRing();
      this.emitHud();
      return { action: 'inspected' };
    }

    // 2. Otherwise try placing selected unit on turf
    if (selectedUnitId) {
      const res = this.tryPlaceUnit(1, selectedUnitId, pt.x, pt.y);
      if (res.ok) {
        this.selectedTowerId = null;
        this.syncInspectRing();
        return { action: 'placed' };
      }
      this.selectedTowerId = null;
      this.syncInspectRing();
      this.emitHud();
      return { action: 'blocked', message: res.reason };
    }

    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
    return { action: 'cleared' };
  }

  public tryPlaceAtScreenPoint(
    owner: 1 | 2,
    unitId: number,
    clientX: number,
    clientY: number
  ): { ok: boolean; reason?: string } {
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) return { ok: false, reason: 'Off arena turf' };
    return this.tryPlaceUnit(owner, unitId, pt.x, pt.y);
  }

  public tryPlaceUnit(
    owner: 1 | 2,
    unitId: number,
    x: number,
    y: number
  ): { ok: boolean; reason?: string } {
    if (this.winner) return { ok: false, reason: 'Match finished' };
    const unit = UNIT_MAP[unitId];
    if (!unit) return { ok: false, reason: 'Unknown unit' };

    const cds = owner === 1 ? this.cooldownsP1 : this.cooldownsP2;
    if ((cds[unitId] || 0) > 0) {
      return { ok: false, reason: 'Unit cooling down' };
    }

    const counts = this.getTowerCounts(owner);
    const capCheck = canPlaceMoreTowers(counts, unit.category, this.matchTime);
    if (!capCheck.allowed) {
      return { ok: false, reason: capCheck.reason };
    }

    const ownerTowers = this.towers.filter((t) => t.owner === owner);
    const posCheck = isValidTurfPosition(this.map.id, owner, x, y, ownerTowers);
    if (!posCheck.valid) {
      return { ok: false, reason: posCheck.reason };
    }

    const sameCopies = ownerTowers.filter((t) => t.unitId === unitId).length;
    const cost = computeTowerPlacementCost(unit.cost, sameCopies);
    const dew = owner === 1 ? this.p1Dew : this.p2Dew;
    if (dew < cost) {
      return { ok: false, reason: `Need ${cost} Dew` };
    }

    if (owner === 1) this.p1Dew -= cost;
    else this.p2Dew -= cost;

    const admin = this.getAdminSettings();
    const cdr =
      owner === 1
        ? Math.min(0.6, (this.p1Trait?.cooldownReduction || 0) * this.p1TraitMult)
        : 0;
    cds[unitId] = admin.instantCooldowns ? 0 : Math.max(0.5, unit.cooldown * (1 - cdr));

    const starLevel =
      owner === 1
        ? this.config.p1UnitStars[String(unitId)] || 1
        : this.config.difficulty === 'nightmare'
        ? 3
        : 1;

    const mesh = buildTowerMesh(unit, owner, 1, this.assets);
    mesh.position.set(to3DX(x), 0, to3DZ(y));
    if (owner === 2) mesh.rotation.y = Math.PI;
    this.scene.add(mesh);

    const tower: PlacedTower = {
      id: `tw_${this.nextTowerId++}`,
      owner,
      unitId,
      starLevel,
      towerLevel: 1,
      priority: 'FIRST',
      totalSpent: cost,
      x,
      y,
      isFertile: posCheck.isFertile,
      fireTimer: 0.15,
      cycleTimer: unit.category === 'summoner' ? 0.5 : (unit.cycleSeconds || 5) * 0.65,
      healTimer: 0,
      squash: 0.35,
      aimAngle: owner === 1 ? 0 : Math.PI,
      mesh,
    };
    this.towers.push(tower);

    this.spawnBurst(to3DX(x), 0.4, to3DZ(y), unit.glowColor, 10);
    if (owner === 1) soundEngine.playPlace();
    this.emitHud();
    return { ok: true };
  }

  public upgradeSelectedTower(): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId && tw.owner === 1);
    if (!t) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit) return false;
    const cost = computeUpgradeCost(unit.cost, t.towerLevel);
    if (cost === null || this.p1Dew < cost) return false;

    this.p1Dew -= cost;
    t.totalSpent += cost;
    t.towerLevel += 1;
    t.squash = 0.42;
    applyTowerLevelVisuals(t.mesh, t.towerLevel, this.assets);
    this.spawnShockwave(to3DX(t.x), to3DZ(t.y), 1.6, '#FBBF24');
    this.spawnBurst(to3DX(t.x), 0.7, to3DZ(t.y), '#FBBF24', 12);
    soundEngine.playUpgrade(t.towerLevel);
    this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public sellSelectedTower(): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    const idx = this.towers.findIndex((tw) => tw.id === this.selectedTowerId && tw.owner === 1);
    if (idx === -1) return false;
    const t = this.towers[idx];
    const refund = computeSellRefund(t.totalSpent);
    this.p1Dew += refund;
    this.scene.remove(t.mesh);
    this.towers.splice(idx, 1);
    this.selectedTowerId = null;
    this.syncInspectRing();
    this.spawnBurst(to3DX(t.x), 0.4, to3DZ(t.y), '#F59E0B', 10);
    this.addFloatingText(to3DX(t.x), 0.9, to3DZ(t.y), `+${refund}`, '#F59E0B', true);
    soundEngine.playSell();
    this.emitHud();
    return true;
  }

  public cycleSelectedTowerPriority(): TargetPriority | null {
    if (!this.selectedTowerId) return null;
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId && tw.owner === 1);
    if (!t) return null;
    const idx = PRIORITY_ORDER.indexOf(t.priority);
    t.priority = PRIORITY_ORDER[(idx + 1) % PRIORITY_ORDER.length];
    this.emitHud();
    return t.priority;
  }

  public clearInspection() {
    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
  }

  private syncInspectRing() {
    const t = this.selectedTowerId
      ? this.towers.find((tw) => tw.id === this.selectedTowerId)
      : null;
    if (!t) {
      this.inspectRangeFill.visible = false;
      this.inspectRangeBorder.visible = false;
      return;
    }
    const unit = UNIT_MAP[t.unitId];
    if (!unit || unit.category !== 'plant' || !unit.range) {
      this.inspectRangeFill.visible = false;
      this.inspectRangeBorder.visible = true;
      this.inspectRangeBorder.position.set(to3DX(t.x), 0.048, to3DZ(t.y));
      this.inspectRangeBorder.scale.setScalar(0.85);
      return;
    }
    const { rangeMult } = computeLevelMultiplier(t.towerLevel);
    const traitRange =
      t.owner === 1 ? 1 + (this.p1Trait?.plantRangeBonus || 0) * this.p1TraitMult : 1;
    const r3 = unit.range * rangeMult * traitRange * WORLD_SCALE;
    this.inspectRangeFill.visible = true;
    this.inspectRangeBorder.visible = true;
    this.inspectRangeFill.position.set(to3DX(t.x), 0.042, to3DZ(t.y));
    this.inspectRangeBorder.position.set(to3DX(t.x), 0.048, to3DZ(t.y));
    this.inspectRangeFill.scale.setScalar(r3);
    this.inspectRangeBorder.scale.setScalar(r3);
  }

  // === ADMIN CHEAT HOOKS ===

  public adminAddDewdrops(amount: number) {
    this.p1Dew += amount;
    this.emitHud();
  }

  public adminHealMotherTree() {
    this.p1Hp = this.p1MaxHp;
    this.spawnShockwave(to3DX(this.map.p1TreePos.x), to3DZ(this.map.p1TreePos.y), 3.0, '#10B981');
    this.emitHud();
  }

  public adminKillEnemyBugs() {
    for (const b of this.bugs) {
      if (b.targetOwner === 1) {
        b.hp = 0;
      }
    }
    this.cleanupDeadBugs();
    this.emitHud();
  }

  public adminSpawnTestBossWave() {
    const ids = [39, 38, 40]; // Ground Boss, Air Dreadnought, Underground Leviathan Wyrm
    for (const id of ids) {
      const unit = UNIT_MAP[id];
      if (unit) this.spawnBugFromUnit(2, unit, 3);
    }
    this.emitHud();
  }

  // === SIMULATION LOOP ===

  private startLoop() {
    this.lastTs = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;

      if (!this.paused) {
        this.step(rawDt);
        this.render();
      }
      this.scheduleNext(tick);
    };
    this.scheduleNext(tick);
  }

  private scheduleNext(cb: () => void) {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const finish = () => {
        if (!this.destroyed) {
          this.softTimerId = window.setTimeout(cb, 50);
        }
      };
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (sync) {
          let polls = 0;
          const check = () => {
            if (this.destroyed) {
              gl.deleteSync(sync);
              return;
            }
            const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            polls += 1;
            if (status !== gl.UNSIGNALED || polls >= 4) {
              gl.deleteSync(sync);
              finish();
            } else {
              window.setTimeout(check, 8);
            }
          };
          check();
          return;
        }
      }
      finish();
    } else {
      this.rafId = requestAnimationFrame(cb);
    }
  }

  private step(rawDt: number) {
    const admin = this.getAdminSettings();
    const dt = rawDt * (admin.gameSpeed || 1);

    // Smooth camera transition between 2D-Top and 2.5D-Angle
    const aspect = this.camera.aspect || 1.77;
    const targetPose = this.getTargetCameraPose(aspect);
    this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, targetPose.pos.x, 8, rawDt);
    this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, targetPose.pos.y, 8, rawDt);
    this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, targetPose.pos.z, 8, rawDt);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetPose.fov, 8, rawDt);

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - rawDt);
      const sx = (Math.random() - 0.5) * this.shakeMag;
      const sz = (Math.random() - 0.5) * this.shakeMag;
      this.camera.position.set(this.currentCamPos.x + sx, this.currentCamPos.y, this.currentCamPos.z + sz);
    } else {
      this.camera.position.copy(this.currentCamPos);
    }
    this.camera.fov = this.currentFov;
    this.camera.lookAt(this.camLookAt);
    this.camera.updateProjectionMatrix();

    // Rotate portal core & Mother Tree gems + gentle canopy sway
    if (this.portalGroup) {
      this.portalGroup.children[1].rotation.y += rawDt * 1.8;
      this.portalGroup.children[0].rotation.z += rawDt * 0.7;
    }
    const g1 = this.p1TreeMesh?.userData.crownGem as THREE.Object3D | undefined;
    const g2 = this.p2TreeMesh?.userData.crownGem as THREE.Object3D | undefined;
    if (g1) g1.rotation.y += rawDt * 1.2;
    if (g2) g2.rotation.y -= rawDt * 1.2;
    const c1 = this.p1TreeMesh?.userData.canopy as THREE.Object3D | undefined;
    const c2 = this.p2TreeMesh?.userData.canopy as THREE.Object3D | undefined;
    if (c1) {
      const f1 = this.p1TreeFlash > 0 ? 1 + Math.sin(this.p1TreeFlash * 40) * 0.06 : 1;
      c1.scale.setScalar(f1);
      c1.rotation.z = Math.sin(this.matchTime * 1.4) * 0.025;
    }
    if (c2) {
      const f2 = this.p2TreeFlash > 0 ? 1 + Math.sin(this.p2TreeFlash * 40) * 0.06 : 1;
      c2.scale.setScalar(f2);
      c2.rotation.z = Math.sin(this.matchTime * 1.4 + 1.2) * 0.025;
    }

    if (this.winner) {
      this.updateVfx(rawDt);
      return;
    }

    this.matchTime += dt;

    // Passive Dewdrop Drip (scales with Sprout +6/s -> Bloom +10/s -> Overgrowth +15/s)
    const phase = getGamePhaseInfo(this.matchTime);
    if (phase.phase !== this.lastPhase) {
      this.lastPhase = phase.phase;
      if (phase.phase === 'bloom' || phase.phase === 'overgrowth') {
        soundEngine.playPhaseTransition(phase.phase);
        this.addFloatingText(0, 2.2, 0, phase.label.toUpperCase(), '#F59E0B', true);
      }
      soundEngine.setMusicScene(
        phase.phase === 'sprout' ? 'early' : phase.phase === 'bloom' ? 'mid' : 'late'
      );
    }
    const mult = admin.dewMultiplier || 1;
    const traitDewBonus = (this.p1Trait?.dewIncomeBonus || 0) * this.p1TraitMult;
    const p1Gain = phase.passiveDewPerSec * (1 + this.p1Pet.dewIncomeBonus + traitDewBonus) * mult * dt;
    const aiRateMult =
      this.config.difficulty === 'nightmare' ? 1.25 : this.config.difficulty === 'easy' ? 0.85 : 1.0;
    const p2Gain = phase.passiveDewPerSec * aiRateMult * mult * dt;
    this.p1Dew += p1Gain;
    this.p2Dew += p2Gain;
    this.p1DewEarned += p1Gain;

    // Pet regen every 10s
    if (this.p1Pet.treeRegenPer10s > 0) {
      this.petRegenTimer += dt;
      if (this.petRegenTimer >= 10) {
        this.petRegenTimer -= 10;
        this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + this.p1Pet.treeRegenPer10s);
        this.addFloatingText(to3DX(this.map.p1TreePos.x), 3.4, to3DZ(this.map.p1TreePos.y), `+${this.p1Pet.treeRegenPer10s} HP`, '#10B981');
      }
    }

    // Cooldowns
    for (const k of Object.keys(this.cooldownsP1)) {
      const id = Number(k);
      this.cooldownsP1[id] = admin.instantCooldowns ? 0 : Math.max(0, this.cooldownsP1[id] - dt);
    }
    for (const k of Object.keys(this.cooldownsP2)) {
      const id = Number(k);
      this.cooldownsP2[id] = Math.max(0, this.cooldownsP2[id] - dt);
    }

    if (this.config.mode === 'ai') {
      this.updateAi(dt);
    }

    this.updateTowers(dt);
    this.updateBugs(dt);
    this.updateProjectiles(dt);
    this.updatePuddles(dt);
    this.cleanupDeadBugs();
    this.updateVfx(dt);

    // Win check
    const w = checkMotherTreeVictory(this.p1Hp, this.p2Hp);
    if (w) {
      this.winner = w;
      this.emitHud();
      this.onMatchEnd(w, this.buildHudSnapshot());
      return;
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.14) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateAi(dt: number) {
    this.aiTimer -= dt;
    if (this.aiTimer > 0) return;
    this.aiTimer =
      this.config.difficulty === 'nightmare' ? 2.1 : this.config.difficulty === 'normal' ? 3.2 : 4.5;

    const p2Towers = this.towers.filter((t) => t.owner === 2);
    const counts = this.getTowerCounts(2);

    // Choose next unit smartly based on needs (no timer lock, AI saves up for higher rarities)
    const candidates = this.p2Deck.filter((id) => {
      const u = UNIT_MAP[id];
      if (!u) return false;
      if (!canPlaceMoreTowers(counts, u.category, this.matchTime).allowed) return false;
      if ((this.cooldownsP2[id] || 0) > 0) return false;
      const same = p2Towers.filter((t) => t.unitId === id).length;
      return this.p2Dew >= computeTowerPlacementCost(u.cost, same);
    });

    if (candidates.length === 0) return;

    // Prefer farm early, then balance defender + summoner
    let chosenId = candidates[0];
    if (counts.farm === 0 && candidates.includes(1)) chosenId = 1;
    else if (counts.plant <= counts.summoner) {
      const plantPick = candidates.find((id) => UNIT_MAP[id]?.category === 'plant');
      if (plantPick) chosenId = plantPick;
      else chosenId = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      chosenId = candidates[Math.floor(Math.random() * candidates.length)];
    }

    // Try random valid turf points on P2 side
    for (let tries = 0; tries < 14; tries++) {
      const rx = 700 + Math.random() * 470;
      const ry = 85 + Math.random() * 550;
      const res = this.tryPlaceUnit(2, chosenId, rx, ry);
      if (res.ok) break;
    }
  }

  private updateTowers(dt: number) {
    const admin = this.getAdminSettings();
    const dewMult = admin.dewMultiplier || 1;

    for (const t of this.towers) {
      const unit = UNIT_MAP[t.unitId];
      if (!unit) continue;

      // Squash & stretch recovery
      if (t.squash > 0) {
        t.squash = Math.max(0, t.squash - dt * 2.8);
        const { powerMult: _p } = computeLevelMultiplier(t.towerLevel);
        void _p;
        const baseS = 1 + (t.towerLevel - 1) * 0.065;
        t.mesh.scale.set(
          baseS * (1 + t.squash * 0.28),
          baseS * (1 - t.squash * 0.22),
          baseS * (1 + t.squash * 0.28)
        );
      }

      const { powerMult, rateMult, rangeMult } = computeLevelMultiplier(t.towerLevel);
      const tileBonus = computeTileBonus(this.map.id, t.isFertile, unit.category);

      if (unit.category === 'farm') {
        t.cycleTimer += dt;
        const cycle = unit.cycleSeconds || 5;
        if (t.cycleTimer >= cycle) {
          t.cycleTimer -= cycle;
          const traitDew = t.owner === 1 ? (this.p1Trait?.dewIncomeBonus || 0) * this.p1TraitMult : 0;
          const petBonus = t.owner === 1 ? 1 + this.p1Pet.dewIncomeBonus + traitDew : 1;
          const gain = Math.round(
            applyStarScaling(unit.dewPerCycle || 20, t.starLevel) *
              powerMult *
              tileBonus.dewYieldMult *
              petBonus *
              dewMult
          );
          if (t.owner === 1) {
            this.p1Dew += gain;
            this.p1DewEarned += gain;
            soundEngine.playDewdropChime();
          } else {
            this.p2Dew += gain;
          }
          t.squash = 0.34;
          this.spawnShockwave(to3DX(t.x), to3DZ(t.y), 1.5, '#F59E0B');
          this.spawnBurst(to3DX(t.x), 0.75, to3DZ(t.y), '#FDE047', 6);
          this.addFloatingText(to3DX(t.x), 1.1, to3DZ(t.y), `+${gain}`, '#F59E0B', true);
        }
      } else if (unit.category === 'summoner') {
        const traitSummon = t.owner === 1 ? 1 + (this.p1Trait?.summonRateBonus || 0) * this.p1TraitMult : 1;
        t.cycleTimer -= dt * rateMult * traitSummon;
        if (t.cycleTimer <= 0) {
          t.cycleTimer = (unit.spawnInterval || 4.0) / (rateMult * traitSummon);
          this.spawnBugFromUnit(t.owner, unit, t.starLevel, t.towerLevel);
          t.squash = 0.32;
          this.spawnBurst(to3DX(t.x), 0.45, to3DZ(t.y), unit.glowColor, 5);
        }
      } else if (unit.category === 'plant') {
        // World-Tree Yggdrasil heals Mother Tree periodically
        if (unit.treeHealPerCycle) {
          t.healTimer += dt;
          if (t.healTimer >= 10) {
            t.healTimer -= 10;
            if (t.owner === 1) {
              this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + unit.treeHealPerCycle);
            } else {
              this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + unit.treeHealPerCycle);
            }
            this.addFloatingText(to3DX(t.x), 1.3, to3DZ(t.y), `+${unit.treeHealPerCycle} TREE`, '#10B981');
          }
        }

        // Check nearby Greenhouse aura (+12% attack speed)
        let auraBonus = 0;
        for (const other of this.towers) {
          if (other.owner !== t.owner || other.id === t.id) continue;
          const ou = UNIT_MAP[other.unitId];
          if (ou?.speedAuraBonus && Math.hypot(other.x - t.x, other.y - t.y) <= 175) {
            auraBonus = Math.max(auraBonus, ou.speedAuraBonus);
          }
        }

        const petSpd = t.owner === 1 ? this.p1Pet.plantSpeedBonus : 0;
        const traitSpd = t.owner === 1 ? (this.p1Trait?.plantSpeedBonus || 0) * this.p1TraitMult : 0;
        const effectiveRate =
          (unit.fireRate || 1) *
          rateMult *
          tileBonus.attackSpeedMult *
          (1 + auraBonus + petSpd + traitSpd);

        t.fireTimer -= dt;
        const traitRange = t.owner === 1 ? 1 + (this.p1Trait?.plantRangeBonus || 0) * this.p1TraitMult : 1;
        const range = (unit.range || 180) * rangeMult * traitRange;
        if (t.fireTimer <= 0) {
          const target = this.pickTargetBug(t, unit, range);
          if (target) {
            t.fireTimer = 1 / Math.max(0.15, effectiveRate);
            this.firePlantAt(t, unit, target, powerMult);
          } else {
            t.fireTimer = 0.08;
          }
        }
      }
    }
  }

  private pickTargetBug(t: PlacedTower, unit: UnitDef, range: number): ActiveBug | null {
    let best: ActiveBug | null = null;
    let bestScore = -Infinity;

    for (const b of this.bugs) {
      if (b.hp <= 0 || b.targetOwner !== t.owner) continue;
      if (!canPlantHitLayer(unit.hitsLayers, b.currentLayer)) continue;
      const dist = Math.hypot(b.x - t.x, b.y - t.y);
      if (dist > range) continue;

      let score = 0;
      if (t.priority === 'FIRST') {
        score = b.totalProgress;
      } else if (t.priority === 'STRONG') {
        score = b.hp + b.totalProgress * 0.001;
      } else if (t.priority === 'CLOSE') {
        score = -dist;
      } else {
        // AIR_SUB
        const layerBonus = b.currentLayer === 'ground' ? 0 : 10000;
        score = layerBonus + b.totalProgress;
      }
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  }

  private firePlantAt(t: PlacedTower, unit: UnitDef, target: ActiveBug, powerMult: number) {
    let dmg = applyStarScaling(unit.damage || 20, t.starLevel) * powerMult;
    let isCrit = false;
    if (t.owner === 1) {
      dmg *= 1 + (this.p1Trait?.plantDamageBonus || 0) * this.p1TraitMult;
      if (target.currentLayer === 'airborne') {
        dmg *= 1 + this.p1Pet.airborneDamageBonus + (this.p1Trait?.airborneDamageBonus || 0) * this.p1TraitMult;
      }
      if (target.currentLayer === 'underground') {
        dmg *= 1 + (this.p1Trait?.undergroundDamageBonus || 0) * this.p1TraitMult;
      }
      const critChance = (this.p1Trait?.critChance || 0) * this.p1TraitMult;
      if (critChance > 0 && Math.random() < critChance) {
        isCrit = true;
        dmg *= this.p1Trait?.critMult || 1.65;
      }
    }
    dmg = Math.round(dmg);

    t.squash = 0.36;
    const dx = target.x - t.x;
    const dy = target.y - t.y;
    const head = t.mesh.userData.head as THREE.Object3D | undefined;
    if (head) {
      head.rotation.y = -Math.atan2(dy, dx);
    }

    // Crisp muzzle flash burst at plant barrel
    this.spawnBurst(to3DX(t.x), 0.72, to3DZ(t.y), isCrit ? '#FDE047' : unit.glowColor, isCrit ? 7 : 4);

    const behavior = unit.behavior || 'projectile';
    const hits = unit.hitsLayers || ['ground'];
    const splashScale =
      t.owner === 1 ? 1 + (this.p1Trait?.splashRadiusBonus || 0) * this.p1TraitMult : 1;

    if (behavior === 'radial_thorns' || behavior === 'seismic_slam') {
      const rad = (unit.splashRadius || unit.range || 150) * splashScale;
      this.spawnShockwave(to3DX(t.x), to3DZ(t.y), rad * WORLD_SCALE, unit.glowColor);
      if (behavior === 'seismic_slam') this.triggerShake(0.16, 0.14);
      for (const b of this.bugs) {
        if (b.hp > 0 && b.targetOwner === t.owner && canPlantHitLayer(hits, b.currentLayer)) {
          if (Math.hypot(b.x - t.x, b.y - t.y) <= rad) {
            this.damageBug(b, dmg, t.owner, isCrit);
          }
        }
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    if (behavior === 'railgun_laser' || behavior === 'prism_chain' || behavior === 'tesla_fork' || behavior === 'solar_orbital' || behavior === 'yggdrasil_barrage') {
      if (behavior === 'solar_orbital' || behavior === 'yggdrasil_barrage') {
        this.spawnBeamPillar(to3DX(target.x), to3DZ(target.y), unit.glowColor);
        this.spawnShockwave(to3DX(target.x), to3DZ(target.y), (unit.splashRadius || 76) * splashScale * WORLD_SCALE, unit.glowColor);
        this.triggerShake(0.18, 0.16);
        const spl = (unit.splashRadius || 76) * splashScale;
        for (const b of this.bugs) {
          if (b.hp > 0 && b.targetOwner === t.owner && canPlantHitLayer(hits, b.currentLayer)) {
            if (Math.hypot(b.x - target.x, b.y - target.y) <= spl) {
              this.damageBug(b, dmg, t.owner, isCrit);
            }
          }
        }
        if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      } else {
        // Instant beam / chain up to 3 targets
        this.damageBug(target, dmg, t.owner, isCrit);
        this.spawnBeamLine(to3DX(t.x), 0.75, to3DZ(t.y), to3DX(target.x), target.currentLayer === 'airborne' ? 2.1 : 0.25, to3DZ(target.y), unit.glowColor);
        this.spawnBurst(to3DX(target.x), target.currentLayer === 'airborne' ? 2.1 : 0.35, to3DZ(target.y), unit.glowColor, 6);
        if (behavior === 'prism_chain' || behavior === 'tesla_fork') {
          let chains = 0;
          for (const b of this.bugs) {
            if (chains >= 2) break;
            if (b.id !== target.id && b.hp > 0 && b.targetOwner === t.owner && canPlantHitLayer(hits, b.currentLayer)) {
              if (Math.hypot(b.x - target.x, b.y - target.y) <= 145) {
                this.damageBug(b, Math.round(dmg * 0.72), t.owner, isCrit);
                this.spawnBeamLine(to3DX(target.x), 0.4, to3DZ(target.y), to3DX(b.x), 0.4, to3DZ(b.y), unit.glowColor);
                chains++;
              }
            }
          }
        }
        if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      }
      return;
    }

    if (behavior === 'root_spikes' || behavior === 'void_chomp' || behavior === 'tectonic_boulder') {
      const spl = (unit.splashRadius || 42) * splashScale;
      this.spawnShockwave(to3DX(target.x), to3DZ(target.y), spl * WORLD_SCALE, unit.glowColor);
      this.spawnBurst(to3DX(target.x), 0.4, to3DZ(target.y), unit.color, 12);
      if (behavior === 'tectonic_boulder') this.triggerShake(0.18, 0.16);
      for (const b of this.bugs) {
        if (b.hp > 0 && b.targetOwner === t.owner && canPlantHitLayer(hits, b.currentLayer)) {
          if (Math.hypot(b.x - target.x, b.y - target.y) <= spl) {
            this.damageBug(b, dmg, t.owner, isCrit);
          }
        }
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    // Projectile / Lob / Flak / Acid / Spore
    const p = this.projectiles.find((pr) => !pr.active);
    if (!p) return;

    const kind: ActiveProjectile['kind'] =
      behavior === 'splash_lob'
        ? 'lob'
        : behavior === 'flak_air'
        ? 'flak'
        : behavior === 'acid_puddle'
        ? 'acid'
        : behavior === 'spore_mortar'
        ? 'spore'
        : 'direct';

    p.active = true;
    p.owner = t.owner;
    p.x = t.x;
    p.y = t.y;
    p.zHeight = 0.72;
    p.targetBugId = target.id;
    p.targetX = target.x;
    p.targetY = target.y;
    p.damage = dmg;
    p.splashRadius = (unit.splashRadius || 0) * splashScale;
    p.hitsLayers = hits;
    p.color = isCrit ? '#FDE047' : unit.glowColor;
    p.kind = kind;
    p.life = 1.6;
    p.lobDuration = 0.45;
    p.lobProgress = 0;
    p.lobStartX = t.x;
    p.lobStartY = t.y;

    const dist = Math.max(1, Math.hypot(dx, dy));
    const speed = behavior === 'gatling' ? 680 : 460;
    p.vx = (dx / dist) * speed;
    p.vy = (dy / dist) * speed;
    p.vz = 0;

    p.mesh.material = getToyMaterial(p.color, { emissive: 0.72 });
    if (kind === 'direct') {
      p.mesh.scale.set(0.24, 0.13, 0.13);
      p.mesh.rotation.y = -Math.atan2(dy, dx);
    } else {
      p.mesh.scale.setScalar(0.24);
    }
    p.mesh.position.set(to3DX(p.x), p.zHeight, to3DZ(p.y));
    p.mesh.visible = true;

    if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
  }

  private spawnBugFromUnit(
    summonerOwner: 1 | 2,
    unit: UnitDef,
    starLevel: number,
    towerLevel = 1
  ) {
    if (!unit.bug) return;
    if (summonerOwner === 1 || unit.bug.isBoss) {
      soundEngine.playSummon(Boolean(unit.bug.isBoss));
    }
    if (unit.bug.isBoss) {
      this.triggerShake(0.35, 0.22);
      const portalX = summonerOwner === 1 ? 3 : -3;
      this.spawnShockwave(portalX, 0, 2.6, unit.glowColor);
      this.addFloatingText(portalX, 2.1, 0, `${unit.bug.name.toUpperCase()}!`, '#F59E0B', true);
    }
    const count = unit.bug.spawnCount || 1;
    const targetOwner: 1 | 2 = summonerOwner === 1 ? 2 : 1;
    const defPaths = targetOwner === 1 ? this.map.p1DefensePaths : this.map.p2DefensePaths;

    for (let i = 0; i < count; i++) {
      let path = defPaths.upper;
      if (unit.bug.layer === 'underground') {
        path = defPaths.underground;
      } else if (this.map.id === 'twilight_cavern' && (this.nextBugId + i) % 2 === 1) {
        path = defPaths.lower;
      }

      const len = this.computePathLength(path);
      const { powerMult } = computeLevelMultiplier(towerLevel);
      const traitBugHp = summonerOwner === 1 ? 1 + (this.p1Trait?.bugHpBonus || 0) * this.p1TraitMult : 1;
      const hp = Math.round(applyStarScaling(unit.bug.hp, starLevel) * powerMult * traitBugHp);
      const traitBugSpd = summonerOwner === 1 ? (this.p1Trait?.bugSpeedBonus || 0) * this.p1TraitMult : 0;
      const petSpeedMult = summonerOwner === 1 ? 1 + this.p1Pet.bugSpeedBonus + traitBugSpd : 1;
      const speed = unit.bug.speed * petSpeedMult;

      const mesh = buildBugMesh(unit.bug, this.assets);
      const offset = (i - (count - 1) / 2) * 14;
      const sx = path[0].x + offset * 0.5;
      const sy = path[0].y + offset;
      mesh.position.set(to3DX(sx), 0, to3DZ(sy));
      this.scene.add(mesh);

      const bug: ActiveBug = {
        id: this.nextBugId++,
        owner: summonerOwner,
        targetOwner,
        unit,
        hp,
        maxHp: hp,
        speed,
        treeDamage: unit.bug.treeDamage,
        bountyDew: unit.bug.bountyDew,
        baseLayer: unit.bug.layer,
        hybridToLayer: unit.bug.hybridToLayer,
        currentLayer: unit.bug.layer,
        path,
        segIndex: 0,
        segProgress: 0,
        totalProgress: 0,
        totalPathLen: len,
        x: sx,
        y: sy,
        weaveSeed: Math.random() * 10,
        hitFlash: 0,
        erupted: false,
        mesh,
      };
      this.bugs.push(bug);
      if (summonerOwner === 1) this.p1BugsSummoned += 1;
    }
  }

  private computePathLength(pts: { x: number; y: number }[]): number {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    }
    return Math.max(1, total);
  }

  private updateBugs(dt: number) {
    // STRICT BYPASS RULE: bugs NEVER fight or collide with opposing bugs.
    for (const b of this.bugs) {
      if (b.hp <= 0) continue;

      let stepDist = b.speed * dt;
      while (stepDist > 0 && b.segIndex < b.path.length - 1) {
        const a = b.path[b.segIndex];
        const c = b.path[b.segIndex + 1];
        const segLen = Math.max(1, Math.hypot(c.x - a.x, c.y - a.y));
        const remaining = segLen * (1 - b.segProgress);
        if (stepDist >= remaining) {
          stepDist -= remaining;
          b.totalProgress += remaining;
          b.segIndex += 1;
          b.segProgress = 0;
        } else {
          b.segProgress += stepDist / segLen;
          b.totalProgress += stepDist;
          stepDist = 0;
        }
      }

      // Reached target Mother Tree!
      if (b.segIndex >= b.path.length - 1) {
        if (b.targetOwner === 1) {
          this.p1Hp = Math.max(0, this.p1Hp - b.treeDamage);
          this.p1TreeFlash = 0.25;
          this.triggerShake(0.28, 0.24);
          soundEngine.playTreeDamage();
        } else {
          this.p2Hp = Math.max(0, this.p2Hp - b.treeDamage);
          this.p2TreeFlash = 0.25;
        }
        const tPos = b.targetOwner === 1 ? this.map.p1TreePos : this.map.p2TreePos;
        this.addFloatingText(to3DX(tPos.x), 2.8, to3DZ(tPos.y), `-${b.treeDamage}`, '#EF4444');
        this.spawnBurst(to3DX(tPos.x), 1.4, to3DZ(tPos.y), '#EF4444', 12);
        b.hp = 0;
        continue;
      }

      const a = b.path[b.segIndex];
      const c = b.path[b.segIndex + 1];
      b.x = a.x + (c.x - a.x) * b.segProgress;
      b.y = a.y + (c.y - a.y) * b.segProgress;

      // Hybrid Unit #36 Goliath Cicada transitions Underground -> Airborne at 50%
      const progress01 = b.totalProgress / b.totalPathLen;
      const nextLayer = computeEffectiveBugLayer(b.baseLayer, b.hybridToLayer, progress01);
      if (nextLayer !== b.currentLayer) {
        b.currentLayer = nextLayer;
        if (!b.erupted && nextLayer === 'airborne') {
          b.erupted = true;
          soundEngine.playErupt();
          this.spawnBurst(to3DX(b.x), 0.4, to3DZ(b.y), '#14B8A6', 14);
          this.spawnShockwave(to3DX(b.x), to3DZ(b.y), 1.6, '#5EEAD4');
          const subGroup = b.mesh.userData.subGroup as THREE.Group | undefined;
          const wingGroup = b.mesh.userData.wingGroup as THREE.Group | undefined;
          if (subGroup) subGroup.visible = false;
          if (wingGroup) wingGroup.visible = true;
        }
      }

      // Position 3D mesh & animate layer height/wings
      const weave =
        b.unit.bug?.shape === 'firefly' ? Math.sin(this.matchTime * 5 + b.weaveSeed) * 0.45 : 0;
      b.mesh.position.set(to3DX(b.x), 0, to3DZ(b.y) + weave);

      const body = b.mesh.userData.body as THREE.Group | undefined;
      if (body) {
        const heading = -Math.atan2(c.y - a.y, c.x - a.x);
        body.rotation.y = heading;
        if (b.currentLayer === 'airborne') {
          body.position.y = 2.15 + Math.sin(this.matchTime * 7 + b.weaveSeed) * 0.14;
        } else if (b.currentLayer === 'underground') {
          body.position.y = -0.22;
        } else {
          body.position.y = Math.abs(Math.sin(this.matchTime * 11 + b.weaveSeed)) * 0.08;
        }
      }

      const wings = b.mesh.userData.wings as THREE.Mesh[] | undefined;
      if (wings && b.currentLayer === 'airborne') {
        const flap = Math.sin(this.matchTime * 28 + b.weaveSeed) * 0.55;
        wings[0].rotation.x = flap;
        wings[1].rotation.x = -flap;
      }

      const subGroup = b.mesh.userData.subGroup as THREE.Group | undefined;
      if (subGroup && b.currentLayer === 'underground') {
        subGroup.rotation.y += dt * 4.5;
      }

      if (b.hitFlash > 0) {
        b.hitFlash = Math.max(0, b.hitFlash - dt);
        const pulse = 1 + (b.hitFlash / 0.14) * 0.22;
        b.mesh.scale.setScalar(pulse);
      } else if (b.mesh.scale.x !== 1) {
        b.mesh.scale.setScalar(1);
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      if (p.kind !== 'direct') {
        p.lobProgress = Math.min(1, p.lobProgress + dt / p.lobDuration);
        p.x = p.lobStartX + (p.targetX - p.lobStartX) * p.lobProgress;
        p.y = p.lobStartY + (p.targetY - p.lobStartY) * p.lobProgress;
        const arc = Math.sin(p.lobProgress * Math.PI) * 2.55;
        p.zHeight = 0.5 + arc;
        p.mesh.position.set(to3DX(p.x), p.zHeight, to3DZ(p.y));
        p.mesh.rotation.x += dt * 10;
        p.mesh.rotation.z += dt * 8;
        if (Math.random() < 0.35) {
          this.spawnBurst(to3DX(p.x), p.zHeight, to3DZ(p.y), p.color, 1);
        }

        if (p.lobProgress >= 1) {
          this.detonateProjectile(p);
        }
        continue;
      }

      // Direct tracking projectile
      const target = p.targetBugId ? this.bugs.find((b) => b.id === p.targetBugId && b.hp > 0) : null;
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const dist = Math.hypot(dx, dy);
        const speed = 520;
        if (dist < 18) {
          this.damageBug(target, p.damage, p.owner);
          this.spawnBurst(to3DX(p.x), p.zHeight, to3DZ(p.y), p.color, 5);
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vx = (dx / dist) * speed;
        p.vy = (dy / dist) * speed;
        p.mesh.rotation.y = -Math.atan2(dy, dx);
        const targetY3 = target.currentLayer === 'airborne' ? 2.15 : 0.28;
        p.zHeight = THREE.MathUtils.lerp(p.zHeight, targetY3, dt * 10);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.mesh.position.set(to3DX(p.x), p.zHeight, to3DZ(p.y));
    }
  }

  private detonateProjectile(p: ActiveProjectile) {
    p.active = false;
    p.mesh.visible = false;
    if (p.owner === 1) soundEngine.playImpact(p.kind);
    const rad = Math.max(40, p.splashRadius);
    this.spawnShockwave(to3DX(p.targetX), to3DZ(p.targetY), rad * WORLD_SCALE, p.color);
    this.spawnBurst(to3DX(p.targetX), 0.35, to3DZ(p.targetY), p.color, 10);

    for (const b of this.bugs) {
      if (b.hp > 0 && b.targetOwner === p.owner && canPlantHitLayer(p.hitsLayers, b.currentLayer)) {
        if (Math.hypot(b.x - p.targetX, b.y - p.targetY) <= rad) {
          this.damageBug(b, p.damage, p.owner);
        }
      }
    }

    if (p.kind === 'acid') {
      const m = new THREE.Mesh(
        this.assets.geo.disc1,
        new THREE.MeshBasicMaterial({
          color: 0xa3e635,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(to3DX(p.targetX), 0.032, to3DZ(p.targetY));
      m.scale.setScalar(rad * WORLD_SCALE);
      this.scene.add(m);
      this.puddles.push({
        owner: p.owner,
        x: p.targetX,
        y: p.targetY,
        radius: rad,
        dps: Math.round(p.damage * 0.45),
        life: 3.5,
        tickTimer: 0,
        mesh: m,
      });
    }
  }

  private updatePuddles(dt: number) {
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const pud = this.puddles[i];
      pud.life -= dt;
      pud.tickTimer += dt;
      if (pud.tickTimer >= 0.5) {
        pud.tickTimer -= 0.5;
        for (const b of this.bugs) {
          if (b.hp > 0 && b.targetOwner === pud.owner && b.currentLayer === 'ground') {
            if (Math.hypot(b.x - pud.x, b.y - pud.y) <= pud.radius) {
              this.damageBug(b, Math.round(pud.dps * 0.5), pud.owner);
            }
          }
        }
      }
      if (pud.life <= 0) {
        this.scene.remove(pud.mesh);
        (pud.mesh.material as THREE.Material).dispose();
        this.puddles.splice(i, 1);
      }
    }
  }

  private damageBug(b: ActiveBug, amount: number, attackerOwner: 1 | 2, isCrit = false) {
    if (b.hp <= 0) return;
    b.hp -= amount;
    b.hitFlash = 0.14;
    if (attackerOwner === 1) {
      this.p1DamageDealt += amount;
      soundEngine.playHit();
    }
    const y3 = b.currentLayer === 'airborne' ? 2.6 : 0.7;
    this.addFloatingText(
      to3DX(b.x),
      y3,
      to3DZ(b.y),
      isCrit ? `CRIT -${amount}!` : `-${amount}`,
      isCrit ? '#FDE047' : '#FFFFFF',
      false,
      isCrit
    );
    if (isCrit) {
      this.spawnShockwave(to3DX(b.x), to3DZ(b.y), 1.0, '#FDE047');
    }

    if (b.hp <= 0) {
      const dewMult = this.getAdminSettings().dewMultiplier || 1;
      const bountyBonus =
        attackerOwner === 1 ? 1 + (this.p1Trait?.bountyDewBonus || 0) * this.p1TraitMult : 1;
      const bounty = Math.round(b.bountyDew * dewMult * bountyBonus);
      if (attackerOwner === 1) {
        this.p1Dew += bounty;
        this.p1DewEarned += bounty;
        this.p1Kills += 1;
        soundEngine.playBugSquish();

        const healAmt = Math.round((this.p1Trait?.vampiricHealEvery15Kills || 0) * this.p1TraitMult);
        if (healAmt > 0 && this.p1Kills % 12 === 0) {
          this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + healAmt);
          this.spawnBeamLine(
            to3DX(b.x),
            0.5,
            to3DZ(b.y),
            to3DX(this.map.p1TreePos.x),
            1.8,
            to3DZ(this.map.p1TreePos.y),
            '#EC4899'
          );
          this.addFloatingText(
            to3DX(this.map.p1TreePos.x),
            3.2,
            to3DZ(this.map.p1TreePos.y),
            `+${healAmt} SIPHON`,
            '#F472B6'
          );
        }
      } else {
        this.p2Dew += bounty;
      }
      this.addFloatingText(to3DX(b.x), y3 + 0.35, to3DZ(b.y), `+${bounty}`, '#F59E0B', true);
      this.spawnShockwave(to3DX(b.x), to3DZ(b.y), 0.9, b.unit.bug?.accentColor || b.unit.glowColor);
      this.spawnBurst(to3DX(b.x), y3 * 0.6, to3DZ(b.y), b.unit.bug?.accentColor || b.unit.glowColor, 12);
    }
  }

  private cleanupDeadBugs() {
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      if (this.bugs[i].hp <= 0) {
        this.scene.remove(this.bugs[i].mesh);
        this.bugs.splice(i, 1);
      }
    }
  }

  private spawnBurst(x3: number, y3: number, z3: number, hex: string, count: number) {
    const vfx = this.getAdminSettings().vfxIntensity;
    const cap = vfx === 'low' ? Math.ceil(count * 0.4) : vfx === 'overdrive' ? Math.ceil(count * 1.4) : count;
    const mat = getToyMaterial(hex, { emissive: 0.55 });
    let spawned = 0;
    for (const pt of this.particles) {
      if (pt.active) continue;
      pt.active = true;
      pt.x3 = x3;
      pt.y3 = y3;
      pt.z3 = z3;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 3.5;
      pt.vx = Math.cos(a) * spd;
      pt.vy = 1.8 + Math.random() * 3.2;
      pt.vz = Math.sin(a) * spd;
      pt.life = 0.35 + Math.random() * 0.25;
      pt.maxLife = pt.life;
      pt.scale = 0.11 + Math.random() * 0.08;
      pt.mesh.material = mat;
      pt.mesh.position.set(x3, y3, z3);
      pt.mesh.scale.setScalar(pt.scale);
      pt.mesh.visible = true;
      spawned++;
      if (spawned >= cap) break;
    }
  }

  private spawnShockwave(x3: number, z3: number, maxRadius3: number, hex: string) {
    const sw = this.shockwaves.find((s) => !s.active);
    if (!sw) return;
    sw.active = true;
    sw.life = 0.38;
    sw.maxLife = 0.38;
    sw.maxRadius3 = Math.max(0.8, maxRadius3);
    (sw.mesh.material as THREE.MeshBasicMaterial).color.set(hex);
    (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8;
    sw.mesh.position.set(x3, 0.06, z3);
    sw.mesh.scale.setScalar(0.2);
    sw.mesh.visible = true;
  }

  private spawnBeamPillar(x3: number, z3: number, hex: string) {
    const m = new THREE.Mesh(
      this.assets.geo.cyl1,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), transparent: true, opacity: 0.85 })
    );
    m.scale.set(0.55, 12, 0.55);
    m.position.set(x3, 6, z3);
    this.scene.add(m);
    this.beams.push({ life: 0.28, maxLife: 0.28, mesh: m });
  }

  private spawnBeamLine(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    hex: string
  ) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const m = new THREE.Mesh(
      this.assets.geo.cyl1,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), transparent: true, opacity: 0.9 })
    );
    m.scale.set(0.08, len, 0.08);
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    this._dirVec.set(dx, dy, dz).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this._dirVec);
    this.scene.add(m);
    this.beams.push({ life: 0.16, maxLife: 0.16, mesh: m });
  }

  private addFloatingText(
    x3: number,
    y3: number,
    z3: number,
    text: string,
    color: string,
    isDewOrb = false,
    isCrit = false
  ) {
    if (this.floatingTexts.length > 40) this.floatingTexts.shift();
    this.floatingTexts.push({ x3, y3, z3, text, color, life: 0.82, maxLife: 0.82, isDewOrb, isCrit });
  }

  private updateVfx(dt: number) {
    // Ambient floating garden motes & fertile soil aura pulse
    for (const m of this.ambientMotes) {
      const t = this.matchTime * m.speed + m.phase;
      m.mesh.position.set(
        m.baseX + Math.sin(t) * 0.45,
        m.baseY + Math.sin(t * 1.4) * 0.25,
        m.baseZ + Math.cos(t * 0.8) * 0.45
      );
      m.mesh.rotation.y += dt * 1.5;
    }
    const pulse = 1 + Math.sin(this.matchTime * 3.2) * 0.03;
    for (const r of this.fertileRings) {
      const base = r.userData.baseScale || r.scale.x;
      r.userData.baseScale = base;
      r.scale.setScalar(base * pulse);
    }

    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      pt.vy -= 9.8 * dt;
      pt.x3 += pt.vx * dt;
      pt.y3 = Math.max(0.05, pt.y3 + pt.vy * dt);
      pt.z3 += pt.vz * dt;
      pt.mesh.position.set(pt.x3, pt.y3, pt.z3);
      pt.mesh.scale.setScalar(pt.scale * (pt.life / pt.maxLife));
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.2 + prog * sw.maxRadius3);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.78;
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.life -= dt;
      if (bm.life <= 0) {
        this.scene.remove(bm.mesh);
        (bm.mesh.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      } else {
        (bm.mesh.material as THREE.MeshBasicMaterial).opacity = bm.life / bm.maxLife;
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y3 += dt * 1.1;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.p1TreeFlash > 0) this.p1TreeFlash = Math.max(0, this.p1TreeFlash - dt);
    if (this.p2TreeFlash > 0) this.p2TreeFlash = Math.max(0, this.p2TreeFlash - dt);
  }

  private triggerShake(duration: number, mag: number) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
    this.renderOverlay2D();
  }

  private renderOverlay2D() {
    const ctx = this.overlayCtx;
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Placed Tower Role Labels (DEF / SUM / FARM)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 9px "Plus Jakarta Sans", sans-serif';
    for (const t of this.towers) {
      const unit = UNIT_MAP[t.unitId];
      if (!unit) continue;
      this._projVec.set(to3DX(t.x), 0.05, to3DZ(t.y) + 0.72).project(this.camera);
      if (this._projVec.z > 1) continue;
      const sx = ((this._projVec.x + 1) / 2) * w;
      const sy = (-(this._projVec.y - 1) / 2) * h;

      const roleText =
        unit.category === 'summoner'
          ? 'SUM'
          : unit.category === 'farm'
          ? 'FARM'
          : 'DEF';
      const label = t.towerLevel > 1 ? `${roleText} L${t.towerLevel}` : roleText;
      const pillW = t.towerLevel > 1 ? 42 : 30;
      const pillH = 13;
      const bg =
        unit.category === 'summoner'
          ? 'rgba(124, 58, 237, 0.88)'
          : unit.category === 'farm'
          ? 'rgba(217, 119, 6, 0.90)'
          : 'rgba(5, 150, 105, 0.88)';
      const border = t.owner === 1 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(254, 205, 211, 0.95)';

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(sx - pillW / 2, sy - pillH / 2, pillW, pillH, 4);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, sx, sy + 0.5);
    }

    // Bug HP Bars
    for (const b of this.bugs) {
      if (b.hp <= 0) continue;
      const y3 = b.currentLayer === 'airborne' ? 2.85 : 0.75;
      this._projVec.set(to3DX(b.x), y3, to3DZ(b.y)).project(this.camera);
      if (this._projVec.z > 1) continue;
      const sx = ((this._projVec.x + 1) / 2) * w;
      const sy = (-(this._projVec.y - 1) / 2) * h;

      const bw = b.unit.bug?.isBoss ? 48 : 28;
      const bh = b.unit.bug?.isBoss ? 6 : 4;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(sx - bw / 2 - 1, sy - bh / 2 - 1, bw + 2, bh + 2);
      const pct = Math.max(0, Math.min(1, b.hp / b.maxHp));
      ctx.fillStyle = b.targetOwner === 1 ? '#EF4444' : '#10B981';
      ctx.fillRect(sx - bw / 2, sy - bh / 2, bw * pct, bh);
    }

    // Floating Damage & Dewdrop Bounty Orbs
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      this._projVec.set(ft.x3, ft.y3, ft.z3).project(this.camera);
      if (this._projVec.z > 1) continue;
      const sx = ((this._projVec.x + 1) / 2) * w;
      const sy = (-(this._projVec.y - 1) / 2) * h;
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.globalAlpha = alpha;
      ctx.font = ft.isCrit
        ? '800 13px "JetBrains Mono", monospace'
        : ft.isDewOrb
        ? '800 13px "JetBrains Mono", monospace'
        : '700 11px "JetBrains Mono", monospace';
      if (ft.isDewOrb) {
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(sx - 18, sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }

  private getTowerCounts(owner: 1 | 2): TowerCounts {
    const counts: TowerCounts = { total: 0, farm: 0, summoner: 0, plant: 0 };
    for (const t of this.towers) {
      if (t.owner !== owner) continue;
      const u = UNIT_MAP[t.unitId];
      if (!u) continue;
      counts.total += 1;
      counts[u.category] += 1;
    }
    return counts;
  }

  private getUnitCounts(owner: 1 | 2): Record<number, number> {
    const map: Record<number, number> = {};
    for (const t of this.towers) {
      if (t.owner !== owner) continue;
      map[t.unitId] = (map[t.unitId] || 0) + 1;
    }
    return map;
  }

  private buildInspectedSnapshot(): InspectedTowerSnapshot | null {
    if (!this.selectedTowerId) return null;
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId);
    if (!t) return null;
    const unit = UNIT_MAP[t.unitId];
    if (!unit) return null;

    this._projVec.set(to3DX(t.x), 1.4, to3DZ(t.y)).project(this.camera);
    const w = this.overlayCanvas.width || 800;
    const h = this.overlayCanvas.height || 400;
    const screenX = ((this._projVec.x + 1) / 2) * w;
    const screenY = (-(this._projVec.y - 1) / 2) * h;

    const { powerMult } = computeLevelMultiplier(t.towerLevel);
    const nextMult = t.towerLevel < 5 ? computeLevelMultiplier(t.towerLevel + 1).powerMult : null;

    let currentStatLabel = '';
    let nextStatLabel: string | null = null;
    if (unit.category === 'farm') {
      const cur = Math.round(applyStarScaling(unit.dewPerCycle || 22, t.starLevel) * powerMult);
      currentStatLabel = `+${cur} Dew/${unit.cycleSeconds || 5}s`;
      if (nextMult) {
        const nxt = Math.round(applyStarScaling(unit.dewPerCycle || 22, t.starLevel) * nextMult);
        nextStatLabel = `+${nxt} Dew/${unit.cycleSeconds || 5}s`;
      }
    } else if (unit.category === 'plant') {
      const cur = Math.round(applyStarScaling(unit.damage || 20, t.starLevel) * powerMult);
      currentStatLabel = `${cur} DMG • ${(unit.fireRate || 1).toFixed(1)}/s`;
      if (nextMult) {
        const nxt = Math.round(applyStarScaling(unit.damage || 20, t.starLevel) * nextMult);
        nextStatLabel = `${nxt} DMG`;
      }
    } else {
      const curHp = Math.round(applyStarScaling(unit.bug?.hp || 60, t.starLevel) * powerMult);
      currentStatLabel = `${curHp} Bug HP`;
      if (nextMult) {
        const nxtHp = Math.round(applyStarScaling(unit.bug?.hp || 60, t.starLevel) * nextMult);
        nextStatLabel = `${nxtHp} Bug HP`;
      }
    }

    return {
      id: t.id,
      owner: t.owner,
      unitId: t.unitId,
      level: t.towerLevel,
      priority: t.priority,
      totalSpent: t.totalSpent,
      upgradeCost: computeUpgradeCost(unit.cost, t.towerLevel),
      sellRefund: computeSellRefund(t.totalSpent),
      isFertile: t.isFertile,
      currentStatLabel,
      nextStatLabel,
      screenX,
      screenY,
    };
  }

  private buildHudSnapshot(): HudSnapshot {
    const phaseInfo = getGamePhaseInfo(this.matchTime);
    return {
      p1Hp: Math.round(this.p1Hp),
      p1MaxHp: this.p1MaxHp,
      p2Hp: Math.round(this.p2Hp),
      p2MaxHp: this.p2MaxHp,
      p1Dew: Math.floor(this.p1Dew),
      p2Dew: Math.floor(this.p2Dew),
      matchTime: this.matchTime,
      phase: phaseInfo.phase,
      passiveDewPerSec: phaseInfo.passiveDewPerSec,
      activeP1Bugs: this.bugs.filter((b) => b.owner === 1).length,
      activeP2Bugs: this.bugs.filter((b) => b.owner === 2).length,
      cooldownsP1: { ...this.cooldownsP1 },
      cooldownsP2: { ...this.cooldownsP2 },
      p1TowerCounts: this.getTowerCounts(1),
      p2TowerCounts: this.getTowerCounts(2),
      maxSummonerCap: getMaxSummonerCap(this.matchTime),
      nextSummonerUnlockInSec: getNextSummonerIncreaseCountdownSec(this.matchTime),
      p1UnitCounts: this.getUnitCounts(1),
      p2UnitCounts: this.getUnitCounts(2),
      inspectedTower: this.buildInspectedSnapshot(),
      winner: this.winner,
      p1DamageDealt: Math.round(this.p1DamageDealt),
      p1BugsSummoned: this.p1BugsSummoned,
      p1DewEarned: Math.round(this.p1DewEarned),
    };
  }

  private emitHud() {
    this.onHudUpdate(this.buildHudSnapshot());
  }

  public dispose() {
    this.destroyed = true;
    soundEngine.setMusicScene('lobby');
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.softTimerId !== null) clearTimeout(this.softTimerId);
    for (const p of this.puddles) (p.mesh.material as THREE.Material).dispose();
    for (const b of this.beams) (b.mesh.material as THREE.Material).dispose();
    for (const s of this.shockwaves) (s.mesh.material as THREE.Material).dispose();
    this.envTex.dispose();
    this.assets.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export const ALL_UNITS_COUNT = UNITS.length;
export type { UnitCategory };
