import {
  BreakableWall,
  BreakableWallKind,
  Bridge,
  Building,
  BuildingType,
  Campsite,
  DecorFlora,
  DoorObj,
  ElevationPlatform,
  FurnitureObj,
  ItemId,
  LowPassage,
  LowPassageKind,
  MicroZoneState,
  ObstacleKind,
  PlatformKind,
  Survivor,
  VehicleType,
  WallSegment,
  WaterBody,
  WorkerProfession,
  WorldObstacle,
  WorldProp,
  Zombie,
  ZombieFaceVariant,
  ZombieHairStyle,
} from './types';
import {
  canSpawnAt,
  getDoorExitPoint,
  getWaterStateAt,
  isBlockingAnyDoor,
  isInsideAnyBuilding,
  MICRO_ZONE_SIZE,
  SpawnMaskContext,
  WORLD_SIZE,
} from './rules';

export interface RoadSegment {
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'h' | 'v';
}

export interface PlazaRect {
  x: number;
  y: number;
  w: number;
  h: number;
  zoneId: string;
}

export interface StarterKitSpot {
  itemId: 'backpack' | 'pocket_knife' | 'canned_beans';
  count: number;
  x: number;
  y: number;
}

export interface WorldData {
  zones: MicroZoneState[];
  roads: RoadSegment[];
  plazas: PlazaRect[];
  waterBodies: WaterBody[];
  bridges: Bridge[];
  flora: DecorFlora[];
  campsites: Campsite[];
  buildings: Building[];
  props: WorldProp[];
  obstacles: WorldObstacle[];
  platforms: ElevationPlatform[];
  lowPassages: LowPassage[];
  breakableWalls: BreakableWall[];
  zombies: Zombie[];
  survivors: Survivor[];
  spawnX: number;
  spawnY: number;
  starterHouseId: string;
  starterKit: StarterKitSpot[];
  hotspots: Array<{ x: number; y: number; radius: number; intensity: number; zoneId: string }>;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let uidCounter = 1;
function nextId(prefix: string): string {
  return `${prefix}_${uidCounter++}`;
}

function buildArchitecture(
  type: BuildingType,
  zoneId: string,
  x: number,
  y: number,
  rng: () => number,
  allowLockedEntry: boolean
): Building {
  const T = 18;
  const walls: WallSegment[] = [];
  const doors: DoorObj[] = [];
  const windows: Array<{ x: number; y: number; w: number; h: number; barred?: boolean }> = [];
  const furniture: FurnitureObj[] = [];

  if (type === 'house') {
    const w = 340;
    const h = 280;
    const doorX = x + 70;
    const doorW = 54;

    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });

    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      locked: allowLockedEntry && rng() < 0.25,
      alarmed: allowLockedEntry && rng() < 0.15,
      hp: 80,
    });

    const midY = y + 130;
    walls.push({ x: x + T, y: midY, w: 95, h: 14 });
    walls.push({ x: x + 165, y: midY, w: w - T - 165, h: 14 });
    doors.push({
      id: nextId('door'),
      x: x + T + 95,
      y: midY,
      w: 52,
      h: 14,
      horizontal: true,
      open: false,
      hp: 65,
    });

    const divX = x + 215;
    walls.push({ x: divX, y: y + T, w: 14, h: 65 });
    doors.push({
      id: nextId('door'),
      x: divX,
      y: y + T + 65,
      w: 14,
      h: 47,
      horizontal: false,
      open: false,
      hp: 65,
    });

    windows.push({ x: x + 48, y: y - 2, w: 56, h: T + 4 });
    windows.push({ x: x + w - 104, y: y - 2, w: 56, h: T + 4 });
    windows.push({ x: x + w - T - 2, y: y + 170, w: T + 4, h: 56 });
    windows.push({ x: x + 210, y: y + h - T - 2, w: 60, h: T + 4 });

    furniture.push({ id: nextId('furn'), kind: 'bed', x: x + 30, y: y + 30, w: 72, h: 48, lootable: true, looted: false, lootPool: 'house' });
    furniture.push({ id: nextId('furn'), kind: 'desk', x: x + 135, y: y + 28, w: 56, h: 32, lootable: true, looted: false, lootPool: rng() < 0.45 ? 'electronics' : 'house' });
    furniture.push({ id: nextId('furn'), kind: 'toilet', x: x + 280, y: y + 28, w: 30, h: 34, lootable: false, looted: true, lootPool: 'none' });
    furniture.push({ id: nextId('furn'), kind: 'sink', x: x + 240, y: y + 28, w: 32, h: 24, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'sofa', x: x + 28, y: y + 168, w: 84, h: 36, lootable: true, looted: false, lootPool: 'house' });
    furniture.push({ id: nextId('furn'), kind: 'table', x: x + 140, y: y + 190, w: 54, h: 40, lootable: true, looted: false, lootPool: rng() < 0.35 ? 'hardware' : 'house' });
    furniture.push({ id: nextId('furn'), kind: 'fridge', x: x + 278, y: y + 156, w: 38, h: 38, lootable: true, looted: false, lootPool: 'kitchen' });
    furniture.push({ id: nextId('furn'), kind: 'counter', x: x + 230, y: y + 226, w: 86, h: 30, lootable: true, looted: false, lootPool: 'kitchen' });

    const houseRoofs = ['#7C2D12', '#475569', '#1E3A5F', '#3F6212', '#92400E', '#6B21A8', '#7F1D1D', '#52525B'];
    const houseFloors = ['#D6C7B2', '#CBD5E1', '#D4C5A9', '#C9B9A6'];
    const isStarter = !allowLockedEntry && zoneId === 'NW-NW' && x === 1580 && y === 1980;
    if (isStarter) {
      furniture.push({ id: nextId('furn'), kind: 'tv', x: x + 28, y: y + 234, w: 62, h: 22, lootable: false, looted: true, lootPool: 'none' });
    }

    return {
      id: nextId('bldg'),
      type,
      label: isStarter ? 'Tu Casa' : 'Casa',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: isStarter ? '#334155' : houseRoofs[Math.floor(rng() * houseRoofs.length)],
      floorColor: isStarter ? '#C7B299' : houseFloors[Math.floor(rng() * houseFloors.length)],
      roofAlpha: isStarter ? 0 : 1,
      walls,
      doors,
      windows,
      furniture,
      isStarterHouse: isStarter,
    };
  }

  if (type === 'apartment') {
    const w = 440;
    const h = 360;
    const doorX = x + 190;
    const doorW = 60;

    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });

    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      locked: allowLockedEntry && rng() < 0.3,
      alarmed: allowLockedEntry && rng() < 0.2,
      hp: 95,
    });

    const leftCor = x + 178;
    const rightCor = x + 262;
    walls.push({ x: leftCor, y: y + T, w: 14, h: 80 });
    doors.push({ id: nextId('door'), x: leftCor, y: y + T + 80, w: 14, h: 48, horizontal: false, open: false, hp: 70 });
    walls.push({ x: leftCor, y: y + 146, w: 14, h: 85 });
    doors.push({ id: nextId('door'), x: leftCor, y: y + 231, w: 14, h: 48, horizontal: false, open: false, locked: rng() < 0.3, hp: 70 });
    walls.push({ x: leftCor, y: y + 279, w: 14, h: 63 });
    walls.push({ x: x + T, y: y + 175, w: 160, h: 14 });

    walls.push({ x: rightCor, y: y + T, w: 14, h: 80 });
    doors.push({ id: nextId('door'), x: rightCor, y: y + T + 80, w: 14, h: 48, horizontal: false, open: false, hp: 70 });
    walls.push({ x: rightCor, y: y + 146, w: 14, h: 85 });
    doors.push({ id: nextId('door'), x: rightCor, y: y + 231, w: 14, h: 48, horizontal: false, open: false, hp: 70 });
    walls.push({ x: rightCor, y: y + 279, w: 14, h: 63 });
    walls.push({ x: rightCor + 14, y: y + 175, w: w - T - (rightCor - x + 14), h: 14 });

    windows.push({ x: x + 55, y: y - 2, w: 68, h: T + 4 });
    windows.push({ x: x + w - 125, y: y - 2, w: 68, h: T + 4 });
    windows.push({ x: x - 2, y: y + 80, w: T + 4, h: 60 });
    windows.push({ x: x + w - T - 2, y: y + 220, w: T + 4, h: 60 });

    furniture.push({ id: nextId('furn'), kind: 'bed', x: x + 30, y: y + 32, w: 68, h: 44, lootable: true, looted: false, lootPool: 'house' });
    furniture.push({ id: nextId('furn'), kind: 'fridge', x: x + 125, y: y + 30, w: 36, h: 36, lootable: true, looted: false, lootPool: 'kitchen' });
    furniture.push({ id: nextId('furn'), kind: 'sofa', x: x + 30, y: y + 204, w: 80, h: 34, lootable: true, looted: false, lootPool: 'house' });
    furniture.push({ id: nextId('furn'), kind: 'table', x: x + 35, y: y + 275, w: 58, h: 40, lootable: true, looted: false, lootPool: 'hardware' });
    furniture.push({ id: nextId('furn'), kind: 'bed', x: x + 340, y: y + 32, w: 68, h: 44, lootable: true, looted: false, lootPool: 'house' });
    furniture.push({ id: nextId('furn'), kind: 'desk', x: x + 290, y: y + 122, w: 60, h: 32, lootable: true, looted: false, lootPool: 'electronics' });
    furniture.push({ id: nextId('furn'), kind: 'fridge', x: x + 372, y: y + 202, w: 38, h: 38, lootable: true, looted: false, lootPool: 'kitchen' });
    furniture.push({ id: nextId('furn'), kind: 'sofa', x: x + 300, y: y + 290, w: 86, h: 34, lootable: true, looted: false, lootPool: 'house' });

    return {
      id: nextId('bldg'),
      type,
      label: 'Apartamentos',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#475569',
      floorColor: '#CBD5E1',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  if (type === 'hospital') {
    const w = 460;
    const h = 340;
    const doorX = x + 195;
    const doorW = 70;

    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      alarmed: allowLockedEntry && rng() < 0.3,
      hp: 100,
    });

    walls.push({ x: x + 220, y: y + T, w: 14, h: 110 });
    doors.push({ id: nextId('door'), x: x + 220, y: y + T + 110, w: 14, h: 52, horizontal: false, open: false, locked: rng() < 0.35, hp: 75 });
    walls.push({ x: x + T, y: y + 180, w: 140, h: 14 });
    walls.push({ x: x + 234, y: y + 180, w: 140, h: 14 });

    windows.push({ x: x + 65, y: y - 2, w: 80, h: T + 4 });
    windows.push({ x: x + 310, y: y - 2, w: 80, h: T + 4 });

    furniture.push({ id: nextId('furn'), kind: 'counter', x: x + 40, y: y + 250, w: 110, h: 32, lootable: true, looted: false, lootPool: 'electronics' });
    furniture.push({ id: nextId('furn'), kind: 'gurney', x: x + 36, y: y + 36, w: 74, h: 36, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'gurney', x: x + 36, y: y + 100, w: 74, h: 36, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'med_shelf', x: x + 260, y: y + 32, w: 84, h: 28, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'med_shelf', x: x + 356, y: y + 32, w: 76, h: 28, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'gurney', x: x + 340, y: y + 225, w: 74, h: 36, lootable: true, looted: false, lootPool: 'medical' });

    return {
      id: nextId('bldg'),
      type,
      label: 'Clínica Médica',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#DC2626',
      floorColor: '#E2E8F0',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  if (type === 'police') {
    const w = 380;
    const h = 300;
    const doorX = x + 160;
    const doorW = 60;

    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      alarmed: allowLockedEntry && rng() < 0.35,
      hp: 110,
    });

    walls.push({ x: x + 210, y: y + T, w: 14, h: 120 });
    walls.push({ x: x + 210, y: y + 138, w: 92, h: 14 });
    doors.push({
      id: nextId('door'),
      x: x + 302,
      y: y + 138,
      w: 56,
      h: 14,
      horizontal: true,
      open: false,
      locked: rng() < 0.55,
      hp: 110,
    });

    windows.push({ x: x + 50, y: y - 2, w: 68, h: T + 4, barred: true });
    windows.push({ x: x + w - T - 2, y: y + 185, w: T + 4, h: 58, barred: true });

    furniture.push({ id: nextId('furn'), kind: 'desk', x: x + 42, y: y + 40, w: 74, h: 36, lootable: true, looted: false, lootPool: 'electronics' });
    furniture.push({ id: nextId('furn'), kind: 'desk', x: x + 42, y: y + 145, w: 74, h: 36, lootable: true, looted: false, lootPool: 'police' });
    furniture.push({ id: nextId('furn'), kind: 'tactical_box', x: x + 245, y: y + 36, w: 48, h: 36, lootable: true, looted: false, lootPool: 'police' });
    furniture.push({ id: nextId('furn'), kind: 'tactical_box', x: x + 306, y: y + 36, w: 48, h: 36, lootable: true, looted: false, lootPool: 'police' });

    return {
      id: nextId('bldg'),
      type,
      label: 'Comisaría',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#1D4ED8',
      floorColor: '#94A3B8',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  if (type === 'supermarket') {
    const w = 420;
    const h = 300;
    const doorX = x + 170;
    const doorW = 80;

    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      alarmed: allowLockedEntry && rng() < 0.35,
      hp: 85,
    });

    windows.push({ x: x + 40, y: y + h - T - 2, w: 100, h: T + 4 });
    windows.push({ x: x + 280, y: y + h - T - 2, w: 100, h: T + 4 });

    furniture.push({ id: nextId('furn'), kind: 'shelf', x: x + 52, y: y + 48, w: 32, h: 120, lootable: true, looted: false, lootPool: 'food' });
    furniture.push({ id: nextId('furn'), kind: 'shelf', x: x + 150, y: y + 48, w: 32, h: 120, lootable: true, looted: false, lootPool: 'food' });
    furniture.push({ id: nextId('furn'), kind: 'shelf', x: x + 248, y: y + 48, w: 32, h: 120, lootable: true, looted: false, lootPool: 'hardware' });
    furniture.push({ id: nextId('furn'), kind: 'fridge', x: x + 350, y: y + 44, w: 40, h: 60, lootable: true, looted: false, lootPool: 'kitchen' });
    furniture.push({ id: nextId('furn'), kind: 'register', x: x + 46, y: y + 225, w: 80, h: 30, lootable: true, looted: false, lootPool: 'electronics' });
    furniture.push({ id: nextId('furn'), kind: 'register', x: x + 295, y: y + 225, w: 80, h: 30, lootable: true, looted: false, lootPool: 'food' });

    return {
      id: nextId('bldg'),
      type,
      label: 'Supermercado',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#059669',
      floorColor: '#E5E7EB',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  if (type === 'kiosk') {
    const w = 220;
    const h = 180;
    const doorX = x + 82;
    const doorW = 56;
    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      locked: allowLockedEntry && rng() < 0.25,
      alarmed: allowLockedEntry && rng() < 0.2,
      hp: 75,
    });
    windows.push({ x: x + 28, y: y + h - T - 2, w: 46, h: T + 4 });
    windows.push({ x: x + 148, y: y + h - T - 2, w: 46, h: T + 4 });
    furniture.push({ id: nextId('furn'), kind: 'counter', x: x + 32, y: y + 36, w: 88, h: 28, lootable: true, looted: false, lootPool: 'food' });
    furniture.push({ id: nextId('furn'), kind: 'register', x: x + 132, y: y + 36, w: 54, h: 26, lootable: true, looted: false, lootPool: 'electronics' });
    furniture.push({ id: nextId('furn'), kind: 'shelf', x: x + 34, y: y + 92, w: 28, h: 52, lootable: true, looted: false, lootPool: 'food' });
    furniture.push({ id: nextId('furn'), kind: 'fridge', x: x + 160, y: y + 88, w: 34, h: 38, lootable: true, looted: false, lootPool: 'kitchen' });
    return {
      id: nextId('bldg'),
      type,
      label: 'Kiosco',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#B45309',
      floorColor: '#E5E7EB',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  if (type === 'pharmacy') {
    const w = 300;
    const h = 220;
    const doorX = x + 120;
    const doorW = 60;
    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      locked: allowLockedEntry && rng() < 0.35,
      alarmed: allowLockedEntry && rng() < 0.35,
      hp: 85,
    });
    windows.push({ x: x + 34, y: y + h - T - 2, w: 72, h: T + 4 });
    windows.push({ x: x + 194, y: y + h - T - 2, w: 72, h: T + 4 });
    furniture.push({ id: nextId('furn'), kind: 'counter', x: x + 36, y: y + 36, w: 120, h: 28, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'med_shelf', x: x + 190, y: y + 34, w: 76, h: 28, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'med_shelf', x: x + 38, y: y + 106, w: 78, h: 26, lootable: true, looted: false, lootPool: 'medical' });
    furniture.push({ id: nextId('furn'), kind: 'register', x: x + 192, y: y + 112, w: 68, h: 28, lootable: true, looted: false, lootPool: 'electronics' });
    return {
      id: nextId('bldg'),
      type,
      label: 'Farmacia',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#0F766E',
      floorColor: '#F1F5F9',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  if (type === 'workshop') {
    const w = 340;
    const h = 250;
    const doorX = x + 125;
    const doorW = 86;
    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      locked: allowLockedEntry && rng() < 0.3,
      alarmed: allowLockedEntry && rng() < 0.25,
      hp: 105,
    });
    windows.push({ x: x + 34, y: y - 2, w: 68, h: T + 4 });
    windows.push({ x: x + w - 102, y: y - 2, w: 68, h: T + 4 });
    furniture.push({ id: nextId('furn'), kind: 'scrap_rack', x: x + 34, y: y + 36, w: 72, h: 32, lootable: true, looted: false, lootPool: 'hardware' });
    furniture.push({ id: nextId('furn'), kind: 'scrap_rack', x: x + 232, y: y + 36, w: 72, h: 32, lootable: true, looted: false, lootPool: 'smithy' });
    furniture.push({ id: nextId('furn'), kind: 'table', x: x + 132, y: y + 48, w: 68, h: 42, lootable: true, looted: false, lootPool: 'hardware' });
    furniture.push({ id: nextId('furn'), kind: 'desk', x: x + 36, y: y + 150, w: 66, h: 34, lootable: true, looted: false, lootPool: 'electronics' });
    furniture.push({ id: nextId('furn'), kind: 'tactical_box', x: x + 244, y: y + 152, w: 54, h: 36, lootable: true, looted: false, lootPool: 'hardware' });
    return {
      id: nextId('bldg'),
      type,
      label: 'Taller',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#374151',
      floorColor: '#9CA3AF',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  if (type === 'warehouse') {
    const w = 400;
    const h = 280;
    const doorX = x + 155;
    const doorW = 86;
    walls.push({ x, y, w, h: T });
    walls.push({ x, y, w: T, h });
    walls.push({ x: x + w - T, y, w: T, h });
    walls.push({ x, y: y + h - T, w: doorX - x, h: T });
    walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
    doors.push({
      id: nextId('door'),
      x: doorX,
      y: y + h - T,
      w: doorW,
      h: T,
      horizontal: true,
      open: false,
      locked: allowLockedEntry && rng() < 0.4,
      alarmed: allowLockedEntry && rng() < 0.25,
      hp: 115,
    });
    windows.push({ x: x + 44, y: y - 2, w: 72, h: T + 4, barred: true });
    windows.push({ x: x + w - 116, y: y - 2, w: 72, h: T + 4, barred: true });
    furniture.push({ id: nextId('furn'), kind: 'shelf', x: x + 48, y: y + 48, w: 34, h: 118, lootable: true, looted: false, lootPool: 'hardware' });
    furniture.push({ id: nextId('furn'), kind: 'shelf', x: x + 148, y: y + 48, w: 34, h: 118, lootable: true, looted: false, lootPool: 'smithy' });
    furniture.push({ id: nextId('furn'), kind: 'shelf', x: x + 248, y: y + 48, w: 34, h: 118, lootable: true, looted: false, lootPool: 'food' });
    furniture.push({ id: nextId('furn'), kind: 'tactical_box', x: x + 322, y: y + 52, w: 50, h: 36, lootable: true, looted: false, lootPool: 'hardware' });
    furniture.push({ id: nextId('furn'), kind: 'tactical_box', x: x + 322, y: y + 114, w: 50, h: 36, lootable: true, looted: false, lootPool: 'electronics' });
    return {
      id: nextId('bldg'),
      type,
      label: 'Depósito',
      zoneId,
      x,
      y,
      w,
      h,
      roofColor: '#57534E',
      floorColor: '#A8A29E',
      roofAlpha: 1,
      walls,
      doors,
      windows,
      furniture,
    };
  }

  // Blacksmith (Herrería)
  const w = 320;
  const h = 260;
  const doorX = x + 125;
  const doorW = 70;

  walls.push({ x, y, w, h: T });
  walls.push({ x, y, w: T, h });
  walls.push({ x: x + w - T, y, w: T, h });
  walls.push({ x, y: y + h - T, w: doorX - x, h: T });
  walls.push({ x: doorX + doorW, y: y + h - T, w: x + w - (doorX + doorW), h: T });
  doors.push({ id: nextId('door'), x: doorX, y: y + h - T, w: doorW, h: T, horizontal: true, open: false, hp: 100 });

  windows.push({ x: x + 36, y: y + h - T - 2, w: 58, h: T + 4 });
  windows.push({ x: x + 226, y: y + h - T - 2, w: 58, h: T + 4 });

  furniture.push({ id: nextId('furn'), kind: 'forge', x: x + 36, y: y + 34, w: 66, h: 48, lootable: false, looted: true, lootPool: 'none' });
  furniture.push({ id: nextId('furn'), kind: 'anvil', x: x + 130, y: y + 60, w: 46, h: 32, lootable: false, looted: true, lootPool: 'none' });
  furniture.push({ id: nextId('furn'), kind: 'scrap_rack', x: x + 224, y: y + 36, w: 66, h: 34, lootable: true, looted: false, lootPool: 'smithy' });
  furniture.push({ id: nextId('furn'), kind: 'scrap_rack', x: x + 34, y: y + 162, w: 56, h: 34, lootable: true, looted: false, lootPool: 'hardware' });
  furniture.push({ id: nextId('furn'), kind: 'blueprint_table', x: x + 206, y: y + 144, w: 78, h: 48, lootable: true, looted: false, lootPool: 'blueprint' });

  return {
    id: nextId('bldg'),
    type: 'blacksmith',
    label: 'Herrería',
    zoneId,
    x,
    y,
    w,
    h,
    roofColor: '#9A3412',
    floorColor: '#78716C',
    roofAlpha: 1,
    walls,
    doors,
    windows,
    furniture,
  };
}

export function generateWorld(zones: MicroZoneState[], seed = 42069): WorldData {
  uidCounter = 1;
  const rng = createRng(seed);
  const roads: RoadSegment[] = [];
  const plazas: PlazaRect[] = [];
  const waterBodies: WaterBody[] = [];
  const bridges: Bridge[] = [];
  const flora: DecorFlora[] = [];
  const campsites: Campsite[] = [];
  const buildings: Building[] = [];
  const props: WorldProp[] = [];
  const obstacles: WorldObstacle[] = [];
  const platforms: ElevationPlatform[] = [];
  const lowPassages: LowPassage[] = [];
  const breakableWalls: BreakableWall[] = [];
  const zombies: Zombie[] = [];
  const survivors: Survivor[] = [];
  const hotspots: WorldData['hotspots'] = [];

  const halfZone = MICRO_ZONE_SIZE * 0.5;
  for (let i = 0; i < 4; i++) {
    const center = i * MICRO_ZONE_SIZE + halfZone;
    roads.push({ x: 0, y: center - 75, w: WORLD_SIZE, h: 150, orientation: 'h' });
    roads.push({ x: center - 75, y: 0, w: 150, h: WORLD_SIZE, orientation: 'v' });
  }
  // Interconnected secondary urban cross-streets creating real city blocks in each micro-zone
  for (const z of zones) {
    const isForest = z.macroId === 'NE';
    if (!isForest) {
      roads.push({ x: z.x + 1150, y: z.y + 160, w: 96, h: MICRO_ZONE_SIZE - 320, orientation: 'v' });
      roads.push({ x: z.x + 3550, y: z.y + 160, w: 96, h: MICRO_ZONE_SIZE - 320, orientation: 'v' });
      roads.push({ x: z.x + 160, y: z.y + 1150, w: MICRO_ZONE_SIZE - 320, h: 96, orientation: 'h' });
      roads.push({ x: z.x + 160, y: z.y + 3550, w: MICRO_ZONE_SIZE - 320, h: 96, orientation: 'h' });
    }
    // Small neighborhood plaza on corner of central avenue (except NW-NW where starter house sits near avenue)
    if (z.id !== 'NW-NW' && !isForest) {
      plazas.push({ x: z.x + 1320, y: z.y + 1340, w: 420, h: 360, zoneId: z.id });
    } else if (z.id === 'NW-NW') {
      plazas.push({ x: z.x + 2580, y: z.y + 1660, w: 420, h: 340, zoneId: z.id });
    }
  }

  // Winding Rivers & Connecting Lakes across the 4 macro-regions
  waterBodies.push({
    id: 'river_north_south',
    kind: 'river',
    width: 210,
    points: [
      { x: 5400, y: 0 },
      { x: 5850, y: 2400 },
      { x: 6400, y: 4800 },
      { x: 5900, y: 7400 },
      { x: 6600, y: 9800 },
      { x: 7600, y: 12800 },
      { x: 8900, y: 15800 },
      { x: 9600, y: 19200 },
    ],
  });
  waterBodies.push({
    id: 'river_east_west',
    kind: 'river',
    width: 190,
    points: [
      { x: 0, y: 8400 },
      { x: 3100, y: 8900 },
      { x: 6400, y: 9600 },
      { x: 10200, y: 9200 },
      { x: 13800, y: 9800 },
      { x: 16800, y: 8800 },
      { x: 19200, y: 9300 },
    ],
  });
  waterBodies.push(
    { id: 'lake_nw_starter', kind: 'lake', cx: 4160, cy: 4080, rx: 320, ry: 210, angle: 0.25 },
    { id: 'lake_ne_forest', kind: 'lake', cx: 14600, cy: 3200, rx: 560, ry: 340, angle: -0.2 },
    { id: 'lake_sw_industrial', kind: 'lake', cx: 3600, cy: 14800, rx: 460, ry: 290, angle: 0.12 },
    { id: 'lake_se_bastion', kind: 'lake', cx: 14200, cy: 15400, rx: 430, ry: 260, angle: -0.35 }
  );

  // Bridges where main roads cross the rivers + scenic shallow fords
  for (let i = 0; i < 4; i++) {
    const ry = i * MICRO_ZONE_SIZE + halfZone;
    const rx = [5850, 6220, 7400, 9120][i];
    bridges.push({
      id: nextId('br'),
      x: rx - 220,
      y: ry - 86,
      w: 440,
      h: 172,
      kind: i < 2 ? 'wood' : 'concrete',
      orientation: 'h',
    });
  }
  for (let i = 0; i < 4; i++) {
    const rx = i * MICRO_ZONE_SIZE + halfZone;
    const ry = [8800, 9560, 9280, 8920][i];
    bridges.push({
      id: nextId('br'),
      x: rx - 86,
      y: ry - 210,
      w: 172,
      h: 420,
      kind: i === 1 ? 'concrete' : 'wood',
      orientation: 'v',
    });
  }
  bridges.push(
    { id: nextId('ford'), x: 6040, y: 6120, w: 220, h: 110, kind: 'ford', orientation: 'h' },
    { id: nextId('ford'), x: 11850, y: 9420, w: 120, h: 210, kind: 'ford', orientation: 'v' }
  );

  for (let r = 0; r < 4; r++) {
    const cy = r * MICRO_ZONE_SIZE + halfZone;
    for (let x = 320; x < WORLD_SIZE; x += 560) {
      props.push({
        id: nextId('lamp'),
        kind: 'streetlight',
        x,
        y: cy - 92,
        radius: 10,
        hp: 999,
        maxHp: 999,
        hitFlash: 0,
        depleted: false,
      });
    }
  }

  // Spawn safely INSIDE the starter house living room (closed unlocked door, zero zombies, TV glow, starter kit)
  const spawnX = 1710;
  const spawnY = 2144;
  let starterHouseId = '';
  const starterKit: StarterKitSpot[] = [
    { itemId: 'backpack', count: 1, x: 1666, y: 2198 },
    { itemId: 'pocket_knife', count: 1, x: 1756, y: 2144 },
    { itemId: 'canned_beans', count: 2, x: 1796, y: 2180 },
  ];

  // Add park benches & corner dumpsters along urban avenues/plazas
  for (const pl of plazas) {
    props.push(
      { id: nextId('bench'), kind: 'bench', x: pl.x + 110, y: pl.y + 90, radius: 18, hp: 999, maxHp: 999, hitFlash: 0, depleted: false },
      { id: nextId('bench'), kind: 'bench', x: pl.x + pl.w - 110, y: pl.y + 90, radius: 18, hp: 999, maxHp: 999, hitFlash: 0, depleted: false },
      { id: nextId('bench'), kind: 'bench', x: pl.x + 110, y: pl.y + pl.h - 90, radius: 18, hp: 999, maxHp: 999, hitFlash: 0, depleted: false },
      { id: nextId('bench'), kind: 'bench', x: pl.x + pl.w - 110, y: pl.y + pl.h - 90, radius: 18, hp: 999, maxHp: 999, hitFlash: 0, depleted: false },
      { id: nextId('dump'), kind: 'dumpster', x: pl.x + 28, y: pl.y + 28, radius: 22, hp: 120, maxHp: 120, hitFlash: 0, depleted: false }
    );
  }

  const survivorNames = [
    'Mateo', 'Lucía', 'Tomás', 'Valeria', 'Elena', 'Bruno',
    'Camila', 'Diego', 'Sofía', 'Nicolás', 'Martina', 'Lucas',
  ];
  const roles: Array<Survivor['role']> = ['Recolector', 'Constructor', 'Centinela'];
  const shirtColors = ['#465047', '#54453B', '#3A434D', '#573335', '#47434D', '#374844'];
  const hairColors = ['#1F1B1A', '#4A2C1A', '#5C442B', '#3E4247'];

  const zSkins = ['#657061', '#747871', '#566253', '#828078', '#5B6660'];
  const zShirts = ['#26282C', '#381E1E', '#222B25', '#2F2A24', '#332F38', '#1F252E', '#422020', '#36322A'];
  const zHairs: ZombieHairStyle[] = ['bald', 'short', 'long', 'cap'];
  const zHairColors = ['#141216', '#261C17', '#222226', '#35353B', '#3B2F22'];
  const zFaces: ZombieFaceVariant[] = ['cross', 'hollow', 'snarl'];

  const createZombie = (
    zone: MicroZoneState,
    zxPos: number,
    zyPos: number,
    kind: Zombie['kind'],
    profession?: WorkerProfession
  ): Zombie => {
    const maxHp =
      kind === 'mutant'
        ? 155 + zone.dangerLevel * 20
        : kind === 'worker'
          ? 75 + zone.dangerLevel * 10
          : 52 + zone.dangerLevel * 6;
    const speed =
      kind === 'mutant'
        ? 112 + zone.dangerLevel * 6
        : kind === 'worker'
          ? 98 + zone.dangerLevel * 4
          : 78 + zone.dangerLevel * 4;
    const damage = kind === 'mutant' ? 24 : kind === 'worker' ? 14 : 10;

    return {
      id: nextId('zmb'),
      kind,
      profession,
      zoneId: zone.id,
      x: zxPos,
      y: zyPos,
      vx: 0,
      vy: 0,
      radius: kind === 'mutant' ? 23 : 17,
      angle: rng() * Math.PI * 2,
      hp: maxHp,
      maxHp,
      speed,
      damage,
      skinColor: zSkins[Math.floor(rng() * zSkins.length)],
      shirtColor: zShirts[Math.floor(rng() * zShirts.length)],
      hairStyle: zHairs[Math.floor(rng() * zHairs.length)],
      hairColor: zHairColors[Math.floor(rng() * zHairColors.length)],
      faceVariant: zFaces[Math.floor(rng() * zFaces.length)],
      state: 'patrol',
      stateTimer: 0,
      patrolAngle: rng() * Math.PI * 2,
      patrolTimer: 1 + rng() * 3,
      walkPhase: rng() * 6,
      hitFlash: 0,
      koTimer: 0,
      attackCooldown: 0,
      attractTimer: 0,
      homeX: zxPos,
      homeY: zyPos,
    };
  };

  const addObstacle = (kind: ObstacleKind, zoneId: string, ox: number, oy: number) => {
    const dims: Record<ObstacleKind, { w: number; h: number; hp: number; solid: boolean; armed?: boolean }> = {
      padlock_gate: { w: 68, h: 24, hp: 70, solid: true },
      metal_gate: { w: 74, h: 22, hp: 110, solid: true },
      wire_mesh: { w: 64, h: 22, hp: 50, solid: true },
      cracked_wall: { w: 68, h: 26, hp: 90, solid: true },
      secret_wall: { w: 54, h: 24, hp: 40, solid: true },
      cardboard_box: { w: 34, h: 30, hp: 25, solid: false },
      military_crate: { w: 48, h: 36, hp: 95, solid: true },
      rubble_pile: { w: 56, h: 42, hp: 65, solid: true },
      dig_spot: { w: 38, h: 34, hp: 30, solid: false },
      stone_rock: { w: 44, h: 38, hp: 85, solid: true },
      bush_pile: { w: 44, h: 40, hp: 30, solid: false },
      fuse_box: { w: 34, h: 34, hp: 45, solid: true },
      electric_trap: { w: 42, h: 42, hp: 35, solid: false, armed: true },
      broken_radio: { w: 36, h: 30, hp: 40, solid: false },
      generator: { w: 54, h: 42, hp: 100, solid: true },
      water_pipe: { w: 44, h: 26, hp: 60, solid: false },
      gas_puddle: { w: 56, h: 48, hp: 20, solid: false },
      fire_patch: { w: 54, h: 54, hp: 999, solid: false },
      corpse_pile: { w: 46, h: 34, hp: 40, solid: false },
    };
    const d = dims[kind];
    obstacles.push({
      id: nextId('obs'),
      kind,
      x: ox,
      y: oy,
      w: d.w,
      h: d.h,
      hp: d.hp,
      maxHp: d.hp,
      solid: d.solid,
      resolved: false,
      discovered: kind !== 'secret_wall' && kind !== 'electric_trap',
      powered: false,
      armed: d.armed,
      zoneId,
    });
  };

  zones.forEach((zone, zIdx) => {
    const zx = zone.x;
    const zy = zone.y;

    const isStarterZone = zone.id === 'NW-NW';
    const isForestZone = zone.macroId === 'NE';

    const smithyX = zx + 2980;
    const smithyY = zy + 1320;
    zone.smithyX = smithyX + 160;
    zone.smithyY = smithyY + 130;
    buildings.push(buildArchitecture('blacksmith', zone.id, smithyX, smithyY, rng, false));

    const urbanBlockLayouts: Array<{ type: BuildingType; ox: number; oy: number; isStarter?: boolean }> = isStarterZone
      ? [
          // Block around player's safe Starter House (west-center along main avenue y=2400)
          { type: 'house', ox: 1580, oy: 1980, isStarter: true },
          { type: 'house', ox: 1950, oy: 1980 },
          { type: 'house', ox: 1580, oy: 1580 },
          { type: 'house', ox: 1950, oy: 1580 },
          { type: 'kiosk', ox: 1320, oy: 2040 },
          // West residential block
          { type: 'house', ox: 340, oy: 1980 },
          { type: 'house', ox: 720, oy: 1980 },
          { type: 'house', ox: 340, oy: 1580 },
          { type: 'house', ox: 720, oy: 1580 },
          { type: 'pharmacy', ox: 340, oy: 2560 },
          { type: 'house', ox: 720, oy: 2560 },
          { type: 'house', ox: 340, oy: 2940 },
          { type: 'house', ox: 720, oy: 2940 },
          // South-central commercial & residential blocks
          { type: 'house', ox: 1340, oy: 2560 },
          { type: 'house', ox: 1720, oy: 2560 },
          { type: 'kiosk', ox: 2080, oy: 2580 },
          { type: 'apartment', ox: 1340, oy: 2960 },
          { type: 'workshop', ox: 1840, oy: 2980 },
          // East urban blocks
          { type: 'supermarket', ox: 2580, oy: 2560 },
          { type: 'pharmacy', ox: 3080, oy: 2560 },
          { type: 'house', ox: 2580, oy: 2980 },
          { type: 'house', ox: 2980, oy: 2980 },
          { type: 'police', ox: 3760, oy: 1340 },
          { type: 'hospital', ox: 3760, oy: 1780 },
          { type: 'warehouse', ox: 3760, oy: 2560 },
          { type: 'apartment', ox: 2580, oy: 560 },
          { type: 'house', ox: 1340, oy: 660 },
          { type: 'house', ox: 1740, oy: 660 },
          { type: 'house', ox: 340, oy: 660 },
          { type: 'kiosk', ox: 760, oy: 740 },
        ]
      : isForestZone
        ? [
            // Outskirts / Forest macro-region: scattered cabins & key buildings along main road
            { type: 'house', ox: 1320, oy: 1860 },
            { type: 'house', ox: 820, oy: 3180 },
            { type: 'apartment', ox: 3060, oy: 3160 },
            { type: zIdx % 2 === 0 ? 'police' : 'hospital', ox: 3720, oy: 1080 },
            { type: 'kiosk', ox: 1780, oy: 1920 },
            { type: 'house', ox: 2540, oy: 1860 },
            { type: 'workshop', ox: 1340, oy: 2620 },
            { type: 'warehouse', ox: 2680, oy: 2640 },
          ]
        : [
            // Dense city blocks for all residential / industrial / bastion micro-zones
            { type: 'house', ox: 340, oy: 1980 },
            { type: 'house', ox: 720, oy: 1980 },
            { type: 'house', ox: 340, oy: 1580 },
            { type: 'kiosk', ox: 760, oy: 1640 },
            { type: 'house', ox: 1340, oy: 1980 },
            { type: 'house', ox: 1740, oy: 1980 },
            { type: 'apartment', ox: 1840, oy: 1340 },
            { type: 'house', ox: 340, oy: 2560 },
            { type: 'pharmacy', ox: 720, oy: 2560 },
            { type: 'house', ox: 1340, oy: 2560 },
            { type: 'house', ox: 1740, oy: 2560 },
            { type: 'workshop', ox: 1340, oy: 2980 },
            { type: 'warehouse', ox: 1800, oy: 2980 },
            {
              type: zone.macroId === 'SW' ? 'supermarket' : 'hospital',
              ox: 2580,
              oy: 2560,
            },
            {
              type: zone.macroId === 'SE' ? 'police' : 'apartment',
              ox: 3740,
              oy: 1360,
            },
            { type: 'house', ox: 2580, oy: 2980 },
            { type: 'house', ox: 2980, oy: 2980 },
            { type: 'kiosk', ox: 3120, oy: 1980 },
            { type: 'house', ox: 2580, oy: 680 },
            { type: 'house', ox: 1340, oy: 680 },
            { type: 'warehouse', ox: 3740, oy: 2580 },
          ];

    const layouts = urbanBlockLayouts;

    const overlapsExisting = (tx: number, ty: number, tw: number, th: number, pad = 26) => {
      if (tx < 120 || ty < 120 || tx + tw > WORLD_SIZE - 120 || ty + th > WORLD_SIZE - 120) return true;
      for (const eb of buildings) {
        if (tx < eb.x + eb.w + pad && tx + tw + pad > eb.x && ty < eb.y + eb.h + pad && ty + th + pad > eb.y) return true;
      }
      for (const pl of plazas) {
        if (tx < pl.x + pl.w + 14 && tx + tw + 14 > pl.x && ty < pl.y + pl.h + 14 && ty + th + 14 > pl.y) return true;
      }
      for (const rd of roads) {
        if (tx < rd.x + rd.w + 18 && tx + tw + 18 > rd.x && ty < rd.y + rd.h + 18 && ty + th + 18 > rd.y) return true;
      }
      return false;
    };

    layouts.forEach((slot) => {
      const bx = zx + slot.ox;
      const by = zy + slot.oy;
      const estW = slot.type === 'hospital' || slot.type === 'apartment' ? 460 : slot.type === 'warehouse' || slot.type === 'supermarket' ? 420 : 340;
      const estH = slot.type === 'apartment' ? 360 : slot.type === 'hospital' ? 340 : slot.type === 'police' || slot.type === 'supermarket' ? 300 : 280;

      if (!slot.isStarter) {
        // Skip buildings overlapping rivers/lakes or prior structures/roads
        const centerWS = getWaterStateAt(bx + estW * 0.5, by + estH * 0.5, waterBodies, bridges);
        const cornerWS = getWaterStateAt(bx + 20, by + 20, waterBodies, bridges);
        if (centerWS !== 'land' || cornerWS !== 'land') return;
        if (overlapsExisting(bx, by, estW, estH, 16)) return;
      }

      const b = buildArchitecture(slot.type, zone.id, bx, by, rng, !slot.isStarter);
      for (const d of b.doors) {
        const wp = getDoorExitPoint(d, b);
        d.isExterior = wp.isExterior;
        d.outsideX = wp.outsideX;
        d.outsideY = wp.outsideY;
        d.insideX = wp.insideX;
        d.insideY = wp.insideY;
      }

      // Urban zoning & multi-floor vertical architecture
      const isCentral = (zone.col === 1 || zone.col === 2) && (zone.row === 1 || zone.row === 2);
      const isIndustrial = b.type === 'warehouse' || b.type === 'workshop' || b.type === 'blacksmith';
      b.zoneKind = isIndustrial ? 'industrial' : isCentral ? 'downtown' : b.type === 'house' || b.type === 'kiosk' ? 'residential' : 'outskirts';

      if (slot.isStarter) {
        b.floors = 2;
      } else if (b.type === 'apartment') {
        b.floors = isCentral ? 3 + (rng() < 0.55 ? 1 : 0) : 2 + (rng() < 0.5 ? 1 : 0);
      } else if (b.type === 'hospital') {
        b.floors = 3;
      } else if (b.type === 'police' || b.type === 'supermarket' || b.type === 'pharmacy') {
        b.floors = isCentral ? 2 : 1 + (rng() < 0.4 ? 1 : 0);
      } else if (b.type === 'warehouse') {
        b.floors = 2;
      } else if (b.type === 'house') {
        b.floors = rng() < 0.48 ? 2 : 1;
      } else {
        b.floors = 1;
      }

      if ((b.floors ?? 1) >= 2) {
        // Place interior stairwell along the east interior side away from main south doors
        const swW = Math.min(72, Math.max(54, Math.floor(b.w * 0.2)));
        const swH = Math.min(138, Math.max(106, Math.floor(b.h * 0.44)));
        const swX = b.x + b.w - swW - 22;
        const swY = b.y + 24;
        const stairwells: NonNullable<Building['stairwells']> = [];
        for (let f = 0; f < (b.floors ?? 1) - 1; f++) {
          // Alternate climb direction on stacked floors for realistic switchback feel
          const dir = f % 2 === 0 ? 's' : 'n';
          stairwells.push({ x: swX, y: swY, w: swW, h: swH, dir, fromFloor: f, toFloor: f + 1 });
        }
        b.stairwells = stairwells;

        // Add exterior balcony overlooking the street on starter house, apartments, and some 2-floor houses
        if (slot.isStarter || b.type === 'apartment' || (b.type === 'house' && rng() < 0.42)) {
          const balW = Math.min(150, Math.floor(b.w * 0.44));
          b.balcony = {
            x: b.x + Math.floor((b.w - balW) * 0.5),
            y: b.y + b.h,
            w: balW,
            h: 46,
            floor: 1,
          };
        }
      }

      buildings.push(b);
      if (slot.isStarter) {
        starterHouseId = b.id;
      }

      // Add sidewalk dumpster near commercial/apartment buildings (only if clear of neighbors, asphalt roads & doors)
      if ((b.type === 'supermarket' || b.type === 'apartment' || b.type === 'pharmacy' || b.type === 'warehouse' || b.type === 'kiosk') && rng() < 0.72) {
        const dx = b.x + b.w + 30;
        const dy = b.y + b.h - 28;
        if (
          !isInsideAnyBuilding(dx, dy, buildings, 24) &&
          !isBlockingAnyDoor(dx, dy, buildings, 64) &&
          getWaterStateAt(dx, dy, waterBodies, bridges) === 'land' &&
          !roads.some((r) => dx >= r.x - 12 && dx <= r.x + r.w + 12 && dy >= r.y - 12 && dy <= r.y + r.h + 12)
        ) {
          props.push({
            id: nextId('dump'),
            kind: 'dumpster',
            x: dx,
            y: dy,
            radius: 22,
            hp: 120,
            maxHp: 120,
            hitFlash: 0,
            depleted: false,
          });
        }
      }

      if ((slot.type === 'house' || slot.type === 'police') && !slot.isStarter && rng() < 0.45) {
        addObstacle('secret_wall', zone.id, b.x + b.w + 10, b.y + 42);
      }
      if (slot.type === 'supermarket' || slot.type === 'hospital') {
        addObstacle('fuse_box', zone.id, b.x - 42, b.y + 38);
      }

      if ((b.type === 'house' || b.type === 'apartment' || b.type === 'hospital') && !slot.isStarter && rng() < 0.35) {
        const idx = survivors.length;
        if (survivors.filter((sv) => sv.zoneId === zone.id).length < 2) {
          survivors.push({
            id: nextId('surv'),
            name: survivorNames[idx % survivorNames.length],
            role: roles[idx % roles.length],
            zoneId: zone.id,
            x: b.x + b.w * 0.5,
            y: b.y + b.h * 0.45,
            vx: 0,
            vy: 0,
            radius: 15,
            angle: 0,
            hp: 100,
            maxHp: 100,
            recruited: false,
            scared: true,
            aiOrder: 'defend',
            shirtColor: shirtColors[idx % shirtColors.length],
            hairColor: hairColors[idx % hairColors.length],
            walkPhase: 0,
            workTimer: 4,
            attackCooldown: 0,
            homeX: spawnX,
            homeY: spawnY,
            statusBubble: '¡Ayuda!',
          });
        }
      }

      if (b.type !== 'blacksmith' && !slot.isStarter) {
        const indoorCount = b.type === 'hospital' || b.type === 'apartment' ? 2 : rng() < 0.55 ? 1 : 0;
        for (let iz = 0; iz < indoorCount; iz++) {
          const ix = b.x + b.w * (iz === 0 ? 0.45 : 0.72);
          const iy = b.y + b.h * (iz === 0 ? 0.34 : 0.68);
          if (Math.hypot(ix - spawnX, iy - spawnY) < 760) continue;
          const prof: WorkerProfession | undefined =
            b.type === 'hospital' || b.type === 'pharmacy'
              ? 'medic'
              : b.type === 'police'
                ? 'police'
                : b.type === 'supermarket' || b.type === 'kiosk'
                  ? 'chef'
                  : b.type === 'workshop' || b.type === 'warehouse'
                    ? 'mason'
                    : undefined;
          zombies.push(createZombie(zone, ix, iy, prof ? 'worker' : 'basic', prof));
        }
      }
    });

    // Ensure blacksmith doors in this zone also have exterior waypoints
    for (const zb of buildings) {
      if (zb.zoneId === zone.id && zb.type === 'blacksmith') {
        for (const d of zb.doors) {
          const wp = getDoorExitPoint(d, zb);
          d.isExterior = wp.isExterior;
          d.outsideX = wp.outsideX;
          d.outsideY = wp.outsideY;
          d.insideX = wp.insideX;
          d.insideY = wp.insideY;
        }
      }
    }

    const zoneBuildings = buildings.filter((b) => b.zoneId === zone.id);
    const maskCtx: SpawnMaskContext = {
      roads,
      plazas,
      buildings: zoneBuildings,
      waterBodies,
      bridges,
    };

    // Starter neighborhood guaranteed nearby obstacles outside starter house (strictly clear of roads, sidewalks, buildings & doors!)
    if (zone.id === 'NW-NW') {
      const starterObs: Array<{ kind: ObstacleKind; x: number; y: number }> = [
        { kind: 'cardboard_box', x: 1510, y: 2300 },
        { kind: 'dig_spot', x: 2480, y: 2260 },
        { kind: 'stone_rock', x: 2490, y: 2140 },
        { kind: 'bush_pile', x: 2460, y: 2020 },
        { kind: 'water_pipe', x: 1470, y: 2490 },
        { kind: 'gas_puddle', x: 2240, y: 2340 },
        { kind: 'broken_radio', x: 1900, y: 2310 },
        { kind: 'generator', x: 2390, y: 1920 },
        { kind: 'padlock_gate', x: 2420, y: 1800 },
      ];
      for (const so of starterObs) {
        const layerType = so.kind === 'bush_pile' ? 'vegetation' : 'obstacle';
        if (canSpawnAt(so.x, so.y, 24, layerType, maskCtx)) {
          addObstacle(so.kind, zone.id, so.x, so.y);
        }
      }
    }

    // Procedural world obstacles across every expansive 4800x4800 micro-zone
    const zoneObstaclePool: ObstacleKind[] =
      zone.id === 'NW-NW'
        ? [
            'cardboard_box', 'dig_spot', 'stone_rock', 'bush_pile', 'water_pipe',
            'padlock_gate', 'rubble_pile', 'gas_puddle', 'broken_radio', 'generator',
          ]
        : [
            'padlock_gate', 'metal_gate', 'wire_mesh', 'cracked_wall', 'cardboard_box',
            'military_crate', 'rubble_pile', 'dig_spot', 'stone_rock', 'bush_pile',
            'electric_trap', 'broken_radio', 'generator', 'water_pipe', 'gas_puddle', 'corpse_pile',
          ];

    for (let i = 0; i < 28; i++) {
      const ox = zx + 220 + rng() * (MICRO_ZONE_SIZE - 440);
      const oy = zy + 220 + rng() * (MICRO_ZONE_SIZE - 440);
      if (Math.hypot(ox - spawnX, oy - spawnY) < 460) continue;
      const kind = zoneObstaclePool[Math.floor(rng() * zoneObstaclePool.length)];
      const layerType = kind === 'bush_pile' ? 'vegetation' : 'obstacle';
      if (!canSpawnAt(ox, oy, 28, layerType, maskCtx)) continue;
      addObstacle(kind, zone.id, ox, oy);
    }

    // Natural & urban props across expansive forests and routes (varied trees, crates)
    const sedanColors = ['#64748B', '#DC2626', '#2563EB', '#EAB308', '#0F766E', '#7C3AED'];
    const pickVehicleType = (vx: number, vy: number): { type: VehicleType; color: string; radius: number } => {
      const nearHospital = zoneBuildings.some(
        (b) => b.type === 'hospital' && Math.hypot(b.x - vx, b.y - vy) < 760
      );
      if (nearHospital && rng() < 0.55) return { type: 'ambulance', color: '#F8FAFC', radius: 34 };
      const nearPolice = zoneBuildings.some(
        (b) => b.type === 'police' && Math.hypot(b.x - vx, b.y - vy) < 760
      );
      if (nearPolice && rng() < 0.55) return { type: 'police_car', color: '#1E293B', radius: 30 };
      const rollV = rng();
      if (zone.macroId === 'SW' && rollV < 0.32) return { type: 'cargo_truck', color: '#D97706', radius: 38 };
      if (rollV < 0.22) return { type: 'pickup', color: sedanColors[Math.floor(rng() * sedanColors.length)], radius: 32 };
      if (rollV < 0.40) return { type: 'van', color: '#E2E8F0', radius: 33 };
      if (rollV < 0.50) return { type: 'cargo_truck', color: '#475569', radius: 38 };
      if (rollV < 0.56) return { type: 'ambulance', color: '#F8FAFC', radius: 34 };
      if (rollV < 0.62) return { type: 'police_car', color: '#1E293B', radius: 30 };
      return { type: 'sedan', color: sedanColors[Math.floor(rng() * sedanColors.length)], radius: 28 };
    };

    // Trees, pines, and supply crates: strictly validated by canSpawnAt (zero overlap with roads/sidewalks/plazas/buildings/doors/water)
    const treeCrateCount = zone.macroId === 'NE' ? 115 : 46;
    for (let i = 0; i < treeCrateCount; i++) {
      const px = zx + 180 + rng() * (MICRO_ZONE_SIZE - 360);
      const py = zy + 180 + rng() * (MICRO_ZONE_SIZE - 360);

      const roll = rng();
      if (roll < (zone.macroId === 'NE' ? 0.88 : 0.78)) {
        const treeScale = 0.78 + rng() * 0.58;
        const rad = Math.round(20 * treeScale);
        if (!canSpawnAt(px, py, rad, 'vegetation', maskCtx)) continue;
        props.push({
          id: nextId('prop'),
          kind: zone.macroId === 'NE' || rng() < 0.35 ? 'pine' : 'tree',
          x: px,
          y: py,
          radius: rad,
          scale: treeScale,
          variant: Math.floor(rng() * 3),
          hp: Math.round(45 * treeScale),
          maxHp: Math.round(45 * treeScale),
          hitFlash: 0,
          depleted: false,
        });
      } else {
        if (!canSpawnAt(px, py, 18, 'prop', maskCtx)) continue;
        props.push({
          id: nextId('prop'),
          kind: 'crate',
          x: px,
          y: py,
          radius: 18,
          hp: 30,
          maxHp: 30,
          hitFlash: 0,
          depleted: false,
        });
      }
    }

    // Abandoned Vehicles: strictly on asphalt roads / parking lanes (NEVER inside buildings or blocking doors!)
    const zoneRoads = roads.filter((r) => {
      if (r.orientation === 'h') {
        return r.y + r.h > zy + 120 && r.y < zy + MICRO_ZONE_SIZE - 120;
      }
      return r.x + r.w > zx + 120 && r.x < zx + MICRO_ZONE_SIZE - 120;
    });
    const placedVehicles: Array<{ x: number; y: number }> = [];
    const targetVehicles = zone.macroId === 'NE' ? 6 : 16;
    for (let attempt = 0; attempt < targetVehicles * 8 && placedVehicles.length < targetVehicles; attempt++) {
      const road = zoneRoads[Math.floor(rng() * zoneRoads.length)];
      if (!road) break;
      let vx = 0;
      let vy = 0;
      let angle = 0;
      const laneSign = rng() < 0.5 ? -1 : 1;
      if (road.orientation === 'h') {
        const minX = Math.max(zx + 220, road.x + 80);
        const maxX = Math.min(zx + MICRO_ZONE_SIZE - 220, road.x + road.w - 80);
        if (maxX <= minX) continue;
        vx = minX + rng() * (maxX - minX);
        vy = road.y + road.h * 0.5 + laneSign * (road.h * 0.24);
        angle = (laneSign > 0 ? 0 : Math.PI) + (rng() - 0.5) * 0.14;
      } else {
        const minY = Math.max(zy + 220, road.y + 80);
        const maxY = Math.min(zy + MICRO_ZONE_SIZE - 220, road.y + road.h - 80);
        if (maxY <= minY) continue;
        vy = minY + rng() * (maxY - minY);
        vx = road.x + road.w * 0.5 + laneSign * (road.w * 0.24);
        angle = (laneSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + (rng() - 0.5) * 0.14;
      }

      // Avoid intersections so cars don't jam street corners or bridges
      const inIntersection =
        roads.filter((r) => vx >= r.x - 16 && vx <= r.x + r.w + 16 && vy >= r.y - 16 && vy <= r.y + r.h + 16).length >= 2;
      if (inIntersection) continue;
      const vt = pickVehicleType(vx, vy);
      if (!canSpawnAt(vx, vy, vt.radius, 'vehicle', maskCtx)) continue;
      if (Math.hypot(vx - spawnX, vy - spawnY) < 340) continue;
      if (placedVehicles.some((pv) => Math.hypot(pv.x - vx, pv.y - vy) < 150)) continue;

      placedVehicles.push({ x: vx, y: vy });
      props.push({
        id: nextId('prop'),
        kind: 'scrap_car',
        vehicleType: vt.type,
        vehicleColor: vt.color,
        vehicleAngle: angle,
        x: vx,
        y: vy,
        radius: vt.radius,
        hp: 80,
        maxHp: 80,
        hitFlash: 0,
        depleted: false,
        alarmArmed: rng() < 0.42,
        alarmInspected: false,
        doorForced: false,
        tiresTaken: false,
        engineDismantled: false,
        batteryTaken: false,
        fuelTaken: false,
      });
    }

    // Rich decorative vegetation (STRICTLY gated by canSpawnAt — zero bushes on sidewalks/asphalt/buildings/doors!)
    const floraCount = zone.macroId === 'NE' ? 115 : 74;
    for (let i = 0; i < floraCount; i++) {
      const fx = zx + 120 + rng() * (MICRO_ZONE_SIZE - 240);
      const fy = zy + 120 + rng() * (MICRO_ZONE_SIZE - 240);
      const ws = getWaterStateAt(fx, fy, waterBodies, bridges);
      if (ws === 'deep') continue;
      if (ws === 'shallow') {
        if (!canSpawnAt(fx, fy, 16, 'reeds', maskCtx)) continue;
        flora.push({
          id: nextId('fl'),
          kind: 'reeds',
          x: fx,
          y: fy,
          radius: 16,
          angle: rng() * Math.PI * 2,
          color: '#526A27',
          scale: 0.8 + rng() * 0.5,
        });
        continue;
      }

      const fr = rng();
      if (fr < 0.26) {
        const rad = 26 + rng() * 10;
        if (!canSpawnAt(fx, fy, rad, 'vegetation', maskCtx)) continue;
        flora.push({
          id: nextId('fl'),
          kind: 'dense_bush',
          x: fx,
          y: fy,
          radius: rad,
          angle: rng() * Math.PI * 2,
          color: zone.macroId === 'NE' ? '#1E3422' : '#2C3D24',
          scale: 0.85 + rng() * 0.45,
        });
      } else if (fr < 0.56) {
        if (!canSpawnAt(fx, fy, 18, 'vegetation', maskCtx)) continue;
        flora.push({
          id: nextId('fl'),
          kind: 'tall_grass',
          x: fx,
          y: fy,
          radius: 18,
          angle: rng() * Math.PI * 2,
          color: '#3B4D28',
          scale: 0.8 + rng() * 0.5,
        });
      } else if (fr < 0.72) {
        if (!canSpawnAt(fx, fy, 24, 'vegetation', maskCtx)) continue;
        flora.push({
          id: nextId('fl'),
          kind: 'fallen_log',
          x: fx,
          y: fy,
          radius: 24,
          angle: rng() * Math.PI,
          color: '#4E2D1A',
          scale: 0.8 + rng() * 0.45,
        });
      } else if (fr < 0.86) {
        if (!canSpawnAt(fx, fy, 12, 'vegetation', maskCtx)) continue;
        flora.push({
          id: nextId('fl'),
          kind: 'dry_flower',
          x: fx,
          y: fy,
          radius: 12,
          angle: rng() * Math.PI * 2,
          color: rng() < 0.5 ? '#8C5B24' : '#9E7E2F',
          scale: 0.8 + rng() * 0.4,
        });
      } else {
        const rad = 12 + rng() * 8;
        if (!canSpawnAt(fx, fy, rad, 'vegetation', maskCtx)) continue;
        flora.push({
          id: nextId('fl'),
          kind: 'small_rock',
          x: fx,
          y: fy,
          radius: rad,
          angle: rng() * Math.PI * 2,
          color: '#4A525E',
          scale: 0.8 + rng() * 0.45,
        });
      }
    }

    // Abandoned Campsites across forests, suburbs, and near lakes/rivers (NEVER overlapping buildings/roads/water)
    const campCount = zone.macroId === 'NE' ? 2 : 1;
    const tentColors = ['#8F5219', '#254266', '#214A2E', '#6E1F1F', '#7D661F'];
    const isValidCampSpot = (cx: number, cy: number) => {
      const checkPts = [
        [cx, cy],
        [cx - 95, cy - 58],
        [cx + 95, cy - 58],
        [cx - 95, cy + 58],
        [cx + 95, cy + 58],
        [cx + 76, cy + 48],
      ];
      for (const [tx, ty] of checkPts) {
        if (tx < zx + 180 || tx > zx + MICRO_ZONE_SIZE - 180 || ty < zy + 180 || ty > zy + MICRO_ZONE_SIZE - 180) {
          return false;
        }
        if (!canSpawnAt(tx, ty, 32, 'campsite', maskCtx)) return false;
      }
      return true;
    };

    for (let c = 0; c < campCount; c++) {
      let cx = zone.id === 'NW-NW' ? 4280 : zx + 420 + (c % 2 === 0 ? rng() * 680 : MICRO_ZONE_SIZE - 1100 + rng() * 680);
      let cy = zone.id === 'NW-NW' ? 420 : zy + 420 + rng() * 680;
      let foundSpot = isValidCampSpot(cx, cy);
      if (!foundSpot) {
        for (let t = 0; t < 36; t++) {
          const rx = zx + 320 + rng() * (MICRO_ZONE_SIZE - 640);
          const ry = zy + 320 + rng() * (MICRO_ZONE_SIZE - 640);
          if (isValidCampSpot(rx, ry)) {
            cx = rx;
            cy = ry;
            foundSpot = true;
            break;
          }
        }
      }
      if (!foundSpot) continue;

      const tents = [
        {
          id: nextId('tent'),
          x: cx - 88,
          y: cy - 52,
          w: 76,
          h: 58,
          angle: -0.25 + rng() * 0.2,
          color: tentColors[Math.floor(rng() * tentColors.length)],
          torn: rng() < 0.4,
          looted: false,
        },
        {
          id: nextId('tent'),
          x: cx + 42,
          y: cy - 36,
          w: 72,
          h: 54,
          angle: 0.22 + rng() * 0.2,
          color: tentColors[Math.floor(rng() * tentColors.length)],
          torn: rng() < 0.35,
          looted: false,
        },
      ];
      campsites.push({
        id: nextId('camp'),
        zoneId: zone.id,
        x: cx,
        y: cy,
        fireX: cx,
        fireY: cy + 36,
        fireLit: false,
        fireFuel: 0,
        tents,
        crateX: cx + 76,
        crateY: cy + 48,
        crateLooted: false,
        logAngles: [0.3, 1.9, 3.5],
      });
      if (zone.id !== 'NW-NW' && rng() < 0.65) {
        const zxCamp = cx + 140;
        const zyCamp = cy + 95;
        if (canSpawnAt(zxCamp, zyCamp, 16, 'zombie', maskCtx)) {
          zombies.push(createZombie(zone, zxCamp, zyCamp, 'basic'));
        }
      }
    }

    // Ensure at least one varied vehicle parked on the main avenue outside starter house (hidden alarm!)
    if (zone.id === 'NW-NW') {
      const carX = 2020;
      const carY = 2368;
      if (canSpawnAt(carX, carY, 32, 'vehicle', maskCtx)) {
        props.push({
          id: nextId('prop'),
          kind: 'scrap_car',
          vehicleType: 'pickup',
          vehicleColor: '#8B2626',
          vehicleAngle: 0.04,
          x: carX,
          y: carY,
          radius: 32,
          hp: 80,
          maxHp: 80,
          hitFlash: 0,
          depleted: false,
          alarmArmed: true,
          alarmInspected: false,
          doorForced: false,
          tiresTaken: false,
          engineDismantled: false,
          batteryTaken: false,
          fuelTaken: false,
        });
      }
      // Safe exterior stealth bushes outside buildings & strictly clear of roads/sidewalks/doors
      const starterBushes = [
        { x: 1470, y: 2210, r: 28 },
        { x: 2475, y: 2180, r: 30 },
      ];
      for (const sb of starterBushes) {
        if (canSpawnAt(sb.x, sb.y, sb.r, 'vegetation', maskCtx)) {
          flora.push({
            id: nextId('fl'),
            kind: 'dense_bush',
            x: sb.x,
            y: sb.y,
            radius: sb.r,
            angle: 0.4,
            color: '#2C3D24',
            scale: 1.0,
          });
        }
      }
    }

    // Zombie Heatmap & Dynamic Concentration (ZERO hordes in NW-NW!)
    const hotspotCenters = isStarterZone
      ? []
      : [
          { x: zx + 3240, y: zy + 3360, radius: 380, intensity: zone.dangerLevel },
          { x: zx + 3980, y: zy + 1480, radius: 340, intensity: zone.dangerLevel },
        ];
    if (!isStarterZone && zone.dangerLevel >= 3) {
      hotspotCenters.push({ x: zx + 1160, y: zy + 3420, radius: 360, intensity: zone.dangerLevel });
    }
    for (const hs of hotspotCenters) {
      hotspots.push({ ...hs, zoneId: zone.id });
    }

    const dispersedCount = isStarterZone ? 8 : 10 + zone.dangerLevel * 5;
    const hotspotZombieCount = hotspotCenters.length * (5 + zone.dangerLevel * 4);
    const totalZ = dispersedCount + hotspotZombieCount;
    const professions: WorkerProfession[] = ['police', 'firefighter', 'military', 'medic', 'chef', 'mason'];

    for (let i = 0; i < totalZ; i++) {
      let zxPos: number;
      let zyPos: number;
      if (i < dispersedCount) {
        zxPos = zx + 200 + rng() * (MICRO_ZONE_SIZE - 400);
        zyPos = zy + 200 + rng() * (MICRO_ZONE_SIZE - 400);
      } else {
        const hs = hotspotCenters[(i - dispersedCount) % hotspotCenters.length];
        const ang = rng() * Math.PI * 2;
        const dist = 45 + rng() * hs.radius;
        zxPos = Math.max(80, Math.min(WORLD_SIZE - 80, hs.x + Math.cos(ang) * dist));
        zyPos = Math.max(80, Math.min(WORLD_SIZE - 80, hs.y + Math.sin(ang) * dist));
      }

      if (Math.hypot(zxPos - spawnX, zyPos - spawnY) < 760) {
        if (isStarterZone) {
          const ang = Math.atan2(zyPos - spawnY, zxPos - spawnX) || 0.7;
          zxPos = Math.max(120, Math.min(MICRO_ZONE_SIZE - 120, spawnX + Math.cos(ang) * 860));
          zyPos = Math.max(120, Math.min(MICRO_ZONE_SIZE - 120, spawnY + Math.sin(ang) * 860));
        } else {
          zxPos = Math.min(WORLD_SIZE - 120, zxPos + 600);
        }
      }

      // Skip or re-sample if overlapping a building or deep water (never shove blindly into an adjacent building)
      if (!canSpawnAt(zxPos, zyPos, 16, 'zombie', maskCtx)) {
        let relocated = false;
        for (let rTry = 0; rTry < 10; rTry++) {
          const ang = rng() * Math.PI * 2;
          const dist = 260 + rng() * 280;
          const tx = Math.max(zx + 140, Math.min(zx + MICRO_ZONE_SIZE - 140, zxPos + Math.cos(ang) * dist));
          const ty = Math.max(zy + 140, Math.min(zy + MICRO_ZONE_SIZE - 140, zyPos + Math.sin(ang) * dist));
          if (Math.hypot(tx - spawnX, ty - spawnY) >= 760 && canSpawnAt(tx, ty, 16, 'zombie', maskCtx)) {
            zxPos = tx;
            zyPos = ty;
            relocated = true;
            break;
          }
        }
        if (!relocated) continue;
      }

      const roll = rng();
      let kind: Zombie['kind'] = 'basic';
      let profession: WorkerProfession | undefined;
      if (!isStarterZone && roll < 0.10 + zone.dangerLevel * 0.05) {
        kind = 'mutant';
      } else if (roll < (isStarterZone ? 0.25 : 0.45 + zone.dangerLevel * 0.06)) {
        kind = 'worker';
        profession = professions[Math.floor(rng() * professions.length)];
      }

      zombies.push(createZombie(zone, zxPos, zyPos, kind, profession));
    }
  });

  // --- Tactical Verticality Platforms, Crouch-Only Low Passages & Breakable Walls ---
  const chestLootPool: ItemId[] = ['flashlight', 'batteries', 'medkit', 'ammo', 'canned_beans', 'purified_water', 'bandage', 'sledgehammer'];
  const platformOverlaps = (x: number, y: number, w: number, h: number, pad = 18): boolean => {
    for (const b of buildings) {
      if (x < b.x + b.w + pad && x + w + pad > b.x && y < b.y + b.h + pad && y + h + pad > b.y) return true;
    }
    for (const r of roads) {
      if (x < r.x + r.w + 14 && x + w + 14 > r.x && y < r.y + r.h + 14 && y + h + 14 > r.y) return true;
    }
    for (const p of platforms) {
      if (x < p.x + p.w + 10 && x + w + 10 > p.x && y < p.y + p.h + 10 && y + h + 10 > p.y) return true;
    }
    for (const lp of lowPassages) {
      if (x < lp.x + lp.w + 10 && x + w + 10 > lp.x && y < lp.y + lp.h + 10 && y + h + 10 > lp.y) return true;
    }
    for (const bw of breakableWalls) {
      if (x < bw.x + bw.w + 10 && x + w + 10 > bw.x && y < bw.y + bw.h + 10 && y + h + 10 > bw.y) return true;
    }
    if (getWaterStateAt(x + w * 0.5, y + h * 0.5, waterBodies, bridges) !== 'land') return true;
    return false;
  };

  // Starter showcase yard on the NW-NW neighborhood plaza (clear of buildings & roads)
  platforms.push(
    {
      id: 'pl_starter_crates',
      kind: 'crates',
      x: 2624,
      y: 1712,
      w: 68,
      h: 64,
      heightM: 0.65,
      zoneId: 'NW-NW',
    },
    {
      id: 'pl_starter_scaffold',
      kind: 'scaffold',
      x: 2694,
      y: 1712,
      w: 84,
      h: 64,
      heightM: 1.3,
      zoneId: 'NW-NW',
    },
    {
      id: 'pl_starter_roof',
      kind: 'low_roof',
      x: 2780,
      y: 1708,
      w: 118,
      h: 82,
      heightM: 1.9,
      zoneId: 'NW-NW',
      chest: { itemId: 'flashlight', count: 1, looted: false },
    },
    {
      id: 'pl_starter_low_wall',
      kind: 'low_wall',
      x: 2610,
      y: 1938,
      w: 140,
      h: 22,
      heightM: 0.78,
      zoneId: 'NW-NW',
    }
  );
  lowPassages.push(
    {
      id: 'lp_starter_duct',
      kind: 'vent_duct',
      x: 2626,
      y: 1834,
      w: 112,
      h: 56,
      clearanceM: 1.0,
      topHeightM: 2.25,
      zoneId: 'NW-NW',
    },
    {
      id: 'lp_starter_gate',
      kind: 'raised_gate',
      x: 2886,
      y: 1834,
      w: 86,
      h: 36,
      clearanceM: 0.98,
      topHeightM: 2.35,
      zoneId: 'NW-NW',
    }
  );
  breakableWalls.push(
    {
      id: 'bw_starter_brick',
      kind: 'cracked_brick',
      x: 2786,
      y: 1824,
      w: 22,
      h: 86,
      hp: 110,
      maxHp: 110,
      openingType: 'full',
      broken: false,
      zoneId: 'NW-NW',
    },
    {
      id: 'bw_starter_drywall',
      kind: 'drywall',
      x: 2838,
      y: 1824,
      w: 22,
      h: 86,
      hp: 65,
      maxHp: 65,
      openingType: 'low_crouch',
      broken: false,
      zoneId: 'NW-NW',
    }
  );

  // Additional stepped crate/chest right outside starter house south-east corner for instant discovery
  if (!platformOverlaps(1940, 2248, 62, 54, 12)) {
    platforms.push({
      id: 'pl_home_step',
      kind: 'crates',
      x: 1940,
      y: 2248,
      w: 62,
      h: 54,
      heightM: 0.72,
      zoneId: 'NW-NW',
      chest: { itemId: 'batteries', count: 2, looted: false },
    });
  }

  // Scatter platforms, crouch passages & breakable walls across all 16 micro-zones
  const plKinds: PlatformKind[] = ['crates', 'scaffold', 'balcony', 'low_roof', 'low_wall'];
  const lpKinds: LowPassageKind[] = ['vent_duct', 'raised_gate', 'wall_hole', 'under_frame'];
  const bwKinds: BreakableWallKind[] = ['cracked_brick', 'drywall', 'weak_wall'];

  for (const zone of zones) {
    // 5 climbable platforms per zone (with occasional roof/scaffold supply chests)
    let pPlaced = 0;
    for (let tries = 0; tries < 60 && pPlaced < 5; tries++) {
      const kind = plKinds[Math.floor(rng() * plKinds.length)];
      const w = kind === 'low_roof' ? 124 : kind === 'low_wall' ? 136 : kind === 'scaffold' ? 92 : 72;
      const h = kind === 'low_roof' ? 94 : kind === 'low_wall' ? 24 : 68;
      const x = zone.x + 240 + rng() * (MICRO_ZONE_SIZE - 480);
      const y = zone.y + 240 + rng() * (MICRO_ZONE_SIZE - 480);
      if (platformOverlaps(x, y, w, h, 26)) continue;
      const heightM =
        kind === 'low_roof' ? 1.55 : kind === 'balcony' ? 1.35 : kind === 'scaffold' ? 1.1 : kind === 'low_wall' ? 0.76 : 0.68;
      const hasChest = (kind === 'low_roof' || kind === 'scaffold' || kind === 'balcony') && rng() < 0.7;
      platforms.push({
        id: nextId('plat'),
        kind,
        x,
        y,
        w,
        h,
        heightM,
        zoneId: zone.id,
        chest: hasChest
          ? {
              itemId: chestLootPool[Math.floor(rng() * chestLootPool.length)],
              count: 1 + (rng() < 0.28 ? 1 : 0),
              looted: false,
            }
          : undefined,
      });
      pPlaced++;
    }

    // 4 crouch-only passages per zone
    let lPlaced = 0;
    for (let tries = 0; tries < 50 && lPlaced < 4; tries++) {
      const kind = lpKinds[Math.floor(rng() * lpKinds.length)];
      const horizontal = rng() < 0.5;
      const w = horizontal ? 110 : 54;
      const h = horizontal ? 54 : 110;
      const x = zone.x + 260 + rng() * (MICRO_ZONE_SIZE - 520);
      const y = zone.y + 260 + rng() * (MICRO_ZONE_SIZE - 520);
      if (platformOverlaps(x, y, w, h, 26)) continue;
      lowPassages.push({
        id: nextId('lowp'),
        kind,
        x,
        y,
        w,
        h,
        clearanceM: 0.96 + rng() * 0.08,
        topHeightM: kind === 'under_frame' ? 2.15 : 2.35,
        zoneId: zone.id,
      });
      lPlaced++;
    }

    // 5 breakable walls per zone
    let wPlaced = 0;
    for (let tries = 0; tries < 55 && wPlaced < 5; tries++) {
      const kind = bwKinds[Math.floor(rng() * bwKinds.length)];
      const vertical = rng() < 0.5;
      const w = vertical ? 24 : 98;
      const h = vertical ? 98 : 24;
      const x = zone.x + 260 + rng() * (MICRO_ZONE_SIZE - 520);
      const y = zone.y + 260 + rng() * (MICRO_ZONE_SIZE - 520);
      if (platformOverlaps(x, y, w, h, 28)) continue;
      const maxHp = kind === 'cracked_brick' ? 120 : kind === 'weak_wall' ? 90 : 65;
      breakableWalls.push({
        id: nextId('bwall'),
        kind,
        x,
        y,
        w,
        h,
        hp: maxHp,
        maxHp,
        openingType: rng() < 0.42 ? 'low_crouch' : 'full',
        broken: false,
        zoneId: zone.id,
      });
      wPlaced++;
    }
  }

  return {
    zones,
    roads,
    plazas,
    waterBodies,
    bridges,
    flora,
    campsites,
    buildings,
    props,
    obstacles,
    platforms,
    lowPassages,
    breakableWalls,
    zombies,
    survivors,
    spawnX,
    spawnY,
    starterHouseId,
    starterKit,
    hotspots,
  };
}
