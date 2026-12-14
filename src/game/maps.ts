import { FertileZone, MapDef, MapId } from '../types/game';

const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 720;

function buildSunlitMeadow(): MapDef {
  // Winding dirt path across both gardens.
  // P1 Mother Tree on left (82, 360). P2 Mother Tree on right (1198, 360).
  // Bugs spawn at Center Portal (640, 360) and march along their target defense path!
  const p1Path = [
    { x: 640, y: 360 },
    { x: 548, y: 215 },
    { x: 420, y: 215 },
    { x: 350, y: 505 },
    { x: 220, y: 505 },
    { x: 150, y: 360 },
    { x: 82, y: 360 },
  ];

  const p2Path = p1Path.map((pt) => ({ x: WORLD_WIDTH - pt.x, y: pt.y }));

  const p1Zones: { x: number; y: number }[] = [
    { x: 280, y: 175 },
    { x: 285, y: 355 },
    { x: 475, y: 355 },
    { x: 455, y: 560 },
  ];

  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({
      id: `p1_fertile_${idx}`,
      owner: 1,
      x: z.x,
      y: z.y,
      radius: 54,
    });
    fertileZones.push({
      id: `p2_fertile_${idx}`,
      owner: 2,
      x: WORLD_WIDTH - z.x,
      y: z.y,
      radius: 54,
    });
  });

  return {
    id: 'sunlit_meadow',
    name: 'Sunlit Meadow',
    subtitle: 'Classic Winding Twin-Paths',
    mechanicName: 'Fertile Soil Zones',
    mechanicDesc: '4 glowing golden patches per side grant +15% Plant attack speed or +15% Farm Dewdrop yield.',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 1000,
    p1TreePos: { x: 82, y: 360 },
    p2TreePos: { x: 1198, y: 360 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Path,
      lower: p1Path,
      underground: p1Path,
    },
    p2DefensePaths: {
      upper: p2Path,
      lower: p2Path,
      underground: p2Path,
    },
  };
}

function buildTwilightCavern(): MapDef {
  // Split High-Low Double-Lane + Central Underground Crystal Bridge Shortcut!
  const p1Upper = [
    { x: 640, y: 360 },
    { x: 565, y: 175 },
    { x: 375, y: 165 },
    { x: 210, y: 190 },
    { x: 145, y: 305 },
    { x: 82, y: 360 },
  ];
  const p1Lower = [
    { x: 640, y: 360 },
    { x: 565, y: 545 },
    { x: 375, y: 555 },
    { x: 210, y: 530 },
    { x: 145, y: 415 },
    { x: 82, y: 360 },
  ];
  const p1Underground = [
    { x: 640, y: 360 },
    { x: 485, y: 360 },
    { x: 320, y: 360 },
    { x: 165, y: 360 },
    { x: 82, y: 360 },
  ];

  const mirror = (pts: { x: number; y: number }[]) =>
    pts.map((pt) => ({ x: WORLD_WIDTH - pt.x, y: pt.y }));

  return {
    id: 'twilight_cavern',
    name: 'Twilight Cavern',
    subtitle: 'Split High-Low Double-Lane',
    mechanicName: 'Crystal Split & Sub-Bridge',
    mechanicDesc: 'Surface & Air bugs alternate Upper/Lower lanes while Underground bugs rush the central bridge.',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 1000,
    p1TreePos: { x: 82, y: 360 },
    p2TreePos: { x: 1198, y: 360 },
    fertileZones: [],
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

export const MAPS: Record<MapId, MapDef> = {
  sunlit_meadow: buildSunlitMeadow(),
  twilight_cavern: buildTwilightCavern(),
};
