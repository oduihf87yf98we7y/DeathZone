import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addItemToInventory,
  applyNoiseToZombie,
  canCraftRecipe,
  canRepairSlot,
  canSpawnAt,
  canZombieSeePlayer,
  computeZombieVisionRange,
  consumePlayerItem,
  craftRecipe,
  createEmptyPlayer,
  createInitialMicroZones,
  damageBreakableWall,
  damageSlotDurability,
  executeTrade,
  findDoorwayStep,
  FOG_GRID_SIZE,
  getBridgeAt,
  getDoorBashDamage,
  getDoorExitPoint,
  getDoorMaxHp,
  getDoorPrompt,
  getGroundHeightAt,
  getRepairCost,
  getVehiclePrompt,
  getWaterStateAt,
  hasBuildingLineOfSight,
  hasInteriorLineOfSight,
  isBlockedByBreakableWall,
  isBlockedByLowPassage,
  isBlockedByPlatformSide,
  isBlockingAnyDoor,
  isInsideAnyBuilding,
  isInsideBuilding,
  isInStealthBush,
  isNearWaterShore,
  isOnRoad,
  ITEM_DEFS,
  MICRO_ZONE_SIZE,
  BUILDING_FLOOR_HEIGHT_M,
  BUILDING_SLAB_THICKNESS_M,
  getInteriorCeilingAt,
  getMultiFloorSurfaceAt,
  getStairwellHeightAt,
  isBlockedByBuildingWall3D,
  PLAYER_CROUCH_HEIGHT,
  PLAYER_STAND_HEIGHT,
  RECIPE_DEFS,
  repairSlot,
  resolveEntityBuildingCollisions,
  resolveVerticalPhysics,
  revealFogAround,
  rollCampsiteLoot,
  rollLootPool,
  rollVehicleLoot,
  rollZombieLoot,
  SpawnMaskContext,
  spendStamina,
  stepPlayerVerticality,
  stepStamina,
  stepSurvivalNeeds,
  TOOL_MODES,
  TRADE_OFFERS,
  WORLD_SIZE,
} from './rules';
import { generateWorld } from './worldGen';
import { Bridge, DecorFlora, ItemId, WaterBody } from './types';

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('createInitialMicroZones generates 16 expansive micro-zones across 4 macro-regions (double map scale)', () => {
  assert.ok(WORLD_SIZE >= 19200, `WORLD_SIZE must be >= 19200, got ${WORLD_SIZE}`);
  assert.ok(MICRO_ZONE_SIZE >= 4800, `MICRO_ZONE_SIZE must be >= 4800, got ${MICRO_ZONE_SIZE}`);
  const zones = createInitialMicroZones();
  assert.equal(zones.length, 16);
  const macros = new Set(zones.map((z) => z.macroId));
  assert.deepEqual([...macros].sort(), ['NE', 'NW', 'SE', 'SW']);
  assert.equal(zones.every((z) => z.discovered === false), true);
});

test('ITEM_DEFS provides exact 25 resources in each of the 5 core categories (125 total)', () => {
  const defs = Object.values(ITEM_DEFS);
  const counts = {
    tool: defs.filter((d) => d.category === 'tool').length,
    food: defs.filter((d) => d.category === 'food').length,
    drink: defs.filter((d) => d.category === 'drink').length,
    construction: defs.filter((d) => d.category === 'construction').length,
    crafting: defs.filter((d) => d.category === 'crafting').length,
  };
  assert.deepEqual(counts, {
    tool: 25,
    food: 25,
    drink: 25,
    construction: 25,
    crafting: 25,
  });
});

test('TOOL_MODES defines minimum 5 playable modes for all 25 tools and 5 primary weapons', () => {
  const tools = Object.values(ITEM_DEFS)
    .filter((d) => d.category === 'tool')
    .map((d) => d.id);
  assert.equal(tools.length, 25);
  const requiredWeapons: ItemId[] = ['pistol', 'rifle', 'crossbow', 'reinforced_axe', 'spiked_bat'];
  for (const id of [...tools, ...requiredWeapons]) {
    const modes = TOOL_MODES[id];
    assert.ok(modes && modes.length >= 5, `Expected >= 5 modes for ${id}`);
  }
});

test('createEmptyPlayer starts bare-handed with no flashlight and zero battery', () => {
  const p = createEmptyPlayer(100, 100);
  assert.equal(p.flashlightBattery, 0);
  assert.equal(p.flashlightOn, false);
  assert.equal(p.hotbar.every((s) => s === null), true);
  assert.equal(p.bleeding, false);
  assert.equal(p.sick, false);
  assert.equal(p.stress, 0);
});

test('mutant zombies drop nothing under any RNG roll', () => {
  for (let r = 0; r <= 1; r += 0.1) {
    assert.deepEqual(rollZombieLoot('mutant', undefined, () => r), []);
  }
});

test('basic zombie drops 15% of the time (85% empty) and worker zombie drops 25% (75% empty)', () => {
  // Basic: above 0.15 drops nothing
  assert.deepEqual(rollZombieLoot('basic', undefined, () => 0.16), []);
  assert.deepEqual(rollZombieLoot('basic', undefined, () => 0.80), []);
  const hitBasic = rollZombieLoot('basic', undefined, () => 0.05).map((d) => d.itemId);
  assert.deepEqual(hitBasic.slice(0, 5), ['wallet', 'phone', 'coins', 'pocket_knife', 'swiss_knife']);

  // Worker: above 0.25 drops nothing
  assert.deepEqual(rollZombieLoot('worker', 'police', () => 0.26), []);
  assert.deepEqual(rollZombieLoot('worker', 'medic', () => 0.70), []);
  const hitWorker = rollZombieLoot('worker', 'police', () => 0.10);
  assert.ok(hitWorker.length > 0);

  // Monte Carlo check over 2000 kills
  const rng = makeRng(9911);
  let basicHits = 0;
  let workerHits = 0;
  for (let i = 0; i < 2000; i++) {
    if (rollZombieLoot('basic', undefined, rng).length > 0) basicHits++;
    if (rollZombieLoot('worker', 'police', rng).length > 0) workerHits++;
  }
  assert.ok(basicHits >= 240 && basicHits <= 360, `Expected ~15% basic drop rate, got ${basicHits / 20}%`);
  assert.ok(workerHits >= 420 && workerHits <= 580, `Expected ~25% worker drop rate, got ${workerHits / 20}%`);
});

test('rollLootPool enforces realistic scarcity with majority empty containers and rare food/drink', () => {
  // Kitchen/food returns empty for majority of rolls
  assert.deepEqual(rollLootPool('kitchen', true, () => 0.30), []);
  assert.deepEqual(rollLootPool('food', true, () => 0.55), []);
  assert.deepEqual(rollLootPool('house', true, () => 0.45), []);

  const rng = makeRng(1337);
  let emptyCount = 0;
  let foodOrDrinkCount = 0;
  for (let i = 0; i < 1000; i++) {
    const drops = rollLootPool('kitchen', true, rng);
    if (drops.length === 0) {
      emptyCount++;
    } else if (drops.some((d) => ITEM_DEFS[d.itemId].category === 'food' || ITEM_DEFS[d.itemId].category === 'drink')) {
      foodOrDrinkCount++;
    }
  }
  assert.ok(emptyCount >= 520, `Expected majority empty kitchen containers, got ${emptyCount}/1000`);
  assert.ok(foodOrDrinkCount <= 250, `Expected scarce food/drink drops, got ${foodOrDrinkCount}/1000`);
});

test('inventory restricts to 9 hotbar slots until backpack is equipped', () => {
  const p = createEmptyPlayer(100, 100);
  assert.equal(p.hasBackpack, false);

  for (let i = 0; i < 9; i++) {
    const res = addItemToInventory(p, 'pocket_knife', 1);
    assert.equal(res.added, 1);
  }
  const overflow = addItemToInventory(p, 'pocket_knife', 1);
  assert.equal(overflow.added, 0);

  const bp = addItemToInventory(p, 'backpack', 1);
  assert.equal(bp.equippedBackpack, true);
  assert.equal(p.hasBackpack, true);

  const fits = addItemToInventory(p, 'pocket_knife', 1);
  assert.equal(fits.added, 1);
});

test('consumePlayerItem enforces can opener for canned food, battery recharge, and raw meat sickness', () => {
  const p = createEmptyPlayer(100, 100);
  p.hunger = 50;
  addItemToInventory(p, 'canned_beans', 1);

  const blocked = consumePlayerItem(p, 'canned_beans');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.needOpener, true);

  addItemToInventory(p, 'pocket_knife', 1);
  const opened = consumePlayerItem(p, 'canned_beans');
  assert.equal(opened.ok, true);
  assert.ok(p.hunger > 50);

  addItemToInventory(p, 'batteries', 1);
  const batRes = consumePlayerItem(p, 'batteries');
  assert.equal(batRes.ok, true);
  assert.equal(p.flashlightBattery, 50);

  addItemToInventory(p, 'raw_meat', 1);
  const sickRes = consumePlayerItem(p, 'raw_meat', () => 0.1);
  assert.equal(sickRes.ok, true);
  assert.equal(sickRes.becameSick, true);
  assert.equal(p.sick, true);
});

test('blueprint and fire cooking crafting enforce requirements and consume materials', () => {
  const p = createEmptyPlayer(100, 100);
  addItemToInventory(p, 'wood_planks', 6);
  addItemToInventory(p, 'nails', 4);
  const fenceRecipe = RECIPE_DEFS.find((r) => r.id === 'bp_wood_fence')!;
  const unlocked = new Set<string>();

  assert.equal(canCraftRecipe(p, fenceRecipe, unlocked), false);
  unlocked.add('bp_wood_fence');
  assert.equal(canCraftRecipe(p, fenceRecipe, unlocked), true);
  assert.equal(craftRecipe(p, fenceRecipe, unlocked), true);
  assert.equal(p.hotbar.some((s) => s?.itemId === 'wood_fence' && s.count === 2), true);

  addItemToInventory(p, 'raw_meat', 1);
  const cookMeat = RECIPE_DEFS.find((r) => r.id === 'cook_meat')!;
  assert.equal(canCraftRecipe(p, cookMeat, unlocked, false), false);
  assert.equal(canCraftRecipe(p, cookMeat, unlocked, true), true);
  assert.equal(craftRecipe(p, cookMeat, unlocked, true), true);
});

test('community trade exchanges 40 wood_logs for 60 arrows when 1+ zone cleared', () => {
  const p = createEmptyPlayer(100, 100);
  addItemToInventory(p, 'backpack', 1);
  addItemToInventory(p, 'wood_logs', 40);
  const offer = TRADE_OFFERS.find((t) => t.id === 'trade_wood_arrows')!;

  assert.equal(executeTrade(p, offer, 0), false);
  assert.equal(executeTrade(p, offer, 1), true);
  const arrowsCount = [...p.hotbar, ...p.backpack]
    .filter((s) => s?.itemId === 'arrows')
    .reduce((acc, s) => acc + (s?.count ?? 0), 0);
  assert.equal(arrowsCount, 60);
});

test('survival decay is realistically slow and progressive even at 0 hunger/thirst', () => {
  const p = createEmptyPlayer(0, 0);
  stepSurvivalNeeds(p, 60, true);
  assert.ok(p.hunger > 94 && p.hunger < 99, `Expected slow hunger drain over 60s, got ${p.hunger}`);
  assert.ok(p.thirst > 91 && p.thirst < p.hunger, `Expected thirst slightly faster than hunger, got ${p.thirst}`);

  p.hunger = 0;
  p.thirst = 0;
  stepSurvivalNeeds(p, 5, false);
  assert.ok(p.hp > 94 && p.hp < 100, `Expected gradual HP loss at 0, got ${p.hp}`);
});

test('revealFogAround reveals only nearby cells and current zone while keeping distant zones hidden', () => {
  const zones = createInitialMicroZones();
  const fogGrid = new Uint8Array(FOG_GRID_SIZE * FOG_GRID_SIZE);
  const changed = revealFogAround(fogGrid, zones, 1800, 2400, 680);
  assert.equal(changed, true);
  assert.equal(zones[0].discovered, true);
  assert.equal(zones.filter((z) => z.discovered).length, 1);
  const revealedCells = fogGrid.reduce((acc, v) => acc + v, 0);
  assert.ok(revealedCells > 0 && revealedCells < 25);
});

test('isInsideBuilding and hasInteriorLineOfSight enforce physical entry and open doors', () => {
  const b = {
    x: 100,
    y: 100,
    w: 300,
    h: 240,
    walls: [{ x: 100, y: 200, w: 120, h: 16 }],
    doors: [{ id: 'd1', x: 220, y: 200, w: 54, h: 16, horizontal: true, open: false }],
  };
  assert.equal(isInsideBuilding(95, 220, b), false);
  assert.equal(isInsideBuilding(240, 260, b), true);
  assert.equal(hasInteriorLineOfSight(150, 250, 150, 150, b), false);
  assert.equal(hasInteriorLineOfSight(245, 250, 245, 150, b), false);
  b.doors[0].open = true;
  assert.equal(hasInteriorLineOfSight(245, 250, 245, 150, b), true);
});

test('generateWorld enforces no hordes in NW-NW starter zone, >= 750px safe radius, and obstacles', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);
  assert.equal(world.hotspots.some((h) => h.zoneId === 'NW-NW'), false);
  assert.ok(world.obstacles.length > 50, 'Expected interactive world obstacles to be generated');
  for (const z of world.zombies) {
    if (z.zoneId === 'NW-NW') {
      const dist = Math.hypot(z.x - world.spawnX, z.y - world.spawnY);
      assert.ok(dist >= 750, `Starter zone zombie too close to spawn: ${dist}`);
    }
  }
});

test('hasBuildingLineOfSight uses exact ray-AABB to block thin 14px walls and closed doors while passing broken doors', () => {
  const b = {
    x: 200,
    y: 200,
    w: 240,
    h: 200,
    walls: [
      { x: 200, y: 200, w: 90, h: 14 },
      { x: 350, y: 200, w: 90, h: 14 },
    ],
    doors: [{ id: 'd_front', x: 290, y: 200, w: 60, h: 14, horizontal: true, open: false, broken: false }],
  };
  // Even a very long ray passing across a 14px thin wall must be blocked
  assert.equal(hasBuildingLineOfSight(240, 100, 240, 600, [b]), false);
  // Closed door blocks LOS
  assert.equal(hasBuildingLineOfSight(320, 120, 320, 320, [b]), false);
  // Open door allows LOS
  b.doors[0].open = true;
  assert.equal(hasBuildingLineOfSight(320, 120, 320, 320, [b]), true);
  // Broken door stays permanently transparent even if open flag is false
  b.doors[0].open = false;
  b.doors[0].broken = true;
  assert.equal(hasBuildingLineOfSight(320, 120, 320, 320, [b]), true);
});

test('computeZombieVisionRange and canZombieSeePlayer scale realistically with darkness and flashlight', () => {
  const darkRange = computeZombieVisionRange(true, false, false, 'basic');
  const flameRange = computeZombieVisionRange(true, false, true, 'basic');
  const lightRange = computeZombieVisionRange(true, true, false, 'basic');
  const dayRange = computeZombieVisionRange(false, false, false, 'basic');
  assert.ok(darkRange < flameRange && flameRange < dayRange && dayRange < lightRange);

  const z = { x: 100, y: 100, kind: 'basic' as const };
  const p = { x: 320, y: 100 }; // 220px away
  assert.equal(canZombieSeePlayer(z, p, true, false, false, []), false);
  assert.equal(canZombieSeePlayer(z, p, true, true, false, []), true);
  assert.equal(canZombieSeePlayer(z, p, false, false, false, []), true);
});

test('applyNoiseToZombie attracts zombies within range and lets phone/alarm override lower chase/noise states', () => {
  const zFar = {
    x: 900,
    y: 0,
    state: 'patrol' as const,
    attractX: undefined as number | undefined,
    attractY: undefined as number | undefined,
    attractTimer: 0,
    noisePriority: 0,
  };
  assert.equal(applyNoiseToZombie(zFar, 0, 0, 600, 'phone'), false);
  assert.equal(zFar.state, 'patrol');

  const zChase = {
    x: 320,
    y: 0,
    state: 'chase' as 'patrol' | 'alert' | 'investigating' | 'chase' | 'windup' | 'recover' | 'bashing' | 'ko',
    attractX: undefined as number | undefined,
    attractY: undefined as number | undefined,
    attractTimer: 0,
    noisePriority: 0,
  };
  // Minor tool noise does not distract a chasing zombie
  assert.equal(applyNoiseToZombie(zChase, 0, 0, 400, 'tool'), false);
  // Phone ring (600px) distracts chasing zombie toward phone
  assert.equal(applyNoiseToZombie(zChase, 0, 0, 600, 'phone'), true);
  assert.equal(zChase.state, 'alert');
  assert.equal(zChase.attractX, 0);
  // Alarm (1050px) has higher priority and overrides phone
  assert.equal(applyNoiseToZombie(zChase, 50, 50, 1050, 'alarm'), true);
  assert.equal(zChase.attractX, 50);
  assert.equal(zChase.noisePriority, 4);
});

test('findDoorwayStep routes an indoor zombie toward an exterior door when outdoor noise fires', () => {
  const b = {
    x: 200,
    y: 200,
    w: 240,
    h: 220,
    walls: [
      { x: 200, y: 200, w: 240, h: 16 },
      { x: 200, y: 404, w: 88, h: 16 },
      { x: 352, y: 404, w: 88, h: 16 },
      { x: 200, y: 200, w: 16, h: 220 },
      { x: 424, y: 200, w: 16, h: 220 },
    ],
    doors: [{ id: 'exit_south', x: 288, y: 404, w: 64, h: 16, horizontal: true, open: false }],
  };
  const step = findDoorwayStep(320, 300, 320, 650, [b]);
  assert.ok(step, 'Indoor zombie must find exterior doorway');
  assert.equal(step.door.id, 'exit_south');
});

test('door bashing durability breaks standard 80HP door in ~6-10s solo and ~2-4s with 2-3 zombies', () => {
  const woodDoor = { locked: false, welded: false };
  const maxHp = getDoorMaxHp(woodDoor);
  assert.equal(maxHp, 80);
  const dmgPerHit = getDoorBashDamage(woodDoor, 'basic');
  const hitInterval = 0.85;
  const soloHits = Math.ceil(maxHp / dmgPerHit);
  const soloSec = soloHits * hitInterval;
  assert.ok(soloSec >= 6 && soloSec <= 10, `Expected solo door break in 6-10s, got ${soloSec.toFixed(2)}s`);

  const duoSec = Math.ceil(maxHp / (dmgPerHit * 2)) * hitInterval;
  const trioSec = Math.ceil(maxHp / (dmgPerHit * 3)) * hitInterval;
  assert.ok(duoSec >= 2 && duoSec <= 5, `Expected duo door break in ~2-5s, got ${duoSec.toFixed(2)}s`);
  assert.ok(trioSec >= 2 && trioSec <= 4, `Expected trio door break in ~2-4s, got ${trioSec.toFixed(2)}s`);

  const lockedDoor = { locked: true, welded: false };
  const weldedDoor = { locked: false, welded: true };
  assert.ok(getDoorMaxHp(lockedDoor) > maxHp);
  assert.ok(getDoorMaxHp(weldedDoor) > getDoorMaxHp(lockedDoor));
  assert.ok(getDoorBashDamage(lockedDoor, 'basic') < dmgPerHit);
  assert.ok(getDoorBashDamage(weldedDoor, 'basic') < getDoorBashDamage(lockedDoor, 'basic'));
});

test('tool and weapon durability drain to 0 and can be repaired with scrap and duct_tape or motor_oil', () => {
  const p = createEmptyPlayer(0, 0);
  addItemToInventory(p, 'axe', 1);
  const axeSlot = p.hotbar[0]!;
  assert.ok((axeSlot.maxDurability ?? 0) > 0);
  const maxD = axeSlot.maxDurability!;

  const dmg = damageSlotDurability(axeSlot, maxD);
  assert.equal(dmg.broken, true);
  assert.equal(axeSlot.durability, 0);
  assert.equal(canRepairSlot(p, axeSlot), false);

  const cost = getRepairCost('axe');
  for (const c of cost) addItemToInventory(p, c.itemId, c.count);
  assert.equal(canRepairSlot(p, axeSlot), true);
  assert.equal(repairSlot(p, axeSlot), true);
  assert.equal(axeSlot.durability, maxD);
  assert.equal(canRepairSlot(p, axeSlot), false);
});

test('water states distinguish land, shallow, deep, bridge, ford, and shoreline reach', () => {
  const lakes: WaterBody[] = [
    { id: 'l1', kind: 'lake', cx: 1000, cy: 1000, rx: 200, ry: 200, angle: 0 },
  ];
  const bridges: Bridge[] = [
    { id: 'b1', x: 960, y: 780, w: 80, h: 440, orientation: 'v', kind: 'wood' },
    { id: 'f1', x: 1120, y: 960, w: 80, h: 80, orientation: 'h', kind: 'ford' },
  ];
  assert.equal(getWaterStateAt(200, 200, lakes, []), 'land');
  assert.equal(getWaterStateAt(1000, 1000, lakes, []), 'deep');
  assert.equal(getWaterStateAt(1180, 1000, lakes, []), 'shallow');
  assert.equal(getWaterStateAt(1000, 1000, lakes, bridges), 'bridge');
  assert.equal(getWaterStateAt(1160, 1000, lakes, bridges), 'ford');
  assert.ok(getBridgeAt(1000, 1000, bridges) !== null);
  assert.equal(isNearWaterShore(1240, 1000, lakes, 66), true);
  assert.equal(isNearWaterShore(1400, 1000, lakes, 66), false);
});

test('isInStealthBush only triggers inside dense_bush radius', () => {
  const flora: DecorFlora[] = [
    { id: 'fl1', kind: 'dense_bush', x: 500, y: 500, radius: 26, angle: 0, scale: 1, color: '#2E5930' },
    { id: 'fl2', kind: 'tall_grass', x: 600, y: 600, radius: 26, angle: 0, scale: 1, color: '#4E7A38' },
  ];
  assert.equal(isInStealthBush(510, 510, flora), true);
  assert.equal(isInStealthBush(600, 600, flora), false);
});

test('door and vehicle prompts never spoil alarms unless inspected with multimeter', () => {
  const armedDoor = {
    broken: false,
    welded: false,
    locked: false,
    open: false,
    alarmed: true,
    alarmDisarmed: false,
    alarmInspected: false,
  };
  assert.equal(getDoorPrompt(armedDoor).toLowerCase().includes('alarma'), false);
  assert.equal(getDoorPrompt({ ...armedDoor, alarmInspected: true }).toLowerCase().includes('alarma'), true);

  const armedCar = {
    vehicleType: 'police_car' as const,
    alarmArmed: true,
    alarmInspected: false,
  };
  assert.equal(getVehiclePrompt(armedCar).toLowerCase().includes('alarma'), false);
  assert.equal(getVehiclePrompt({ ...armedCar, alarmInspected: true }).toLowerCase().includes('alarma'), true);
});

test('rollVehicleLoot and rollCampsiteLoot enforce scarcity and type-appropriate drops', () => {
  assert.deepEqual(rollVehicleLoot('ambulance', () => 0.1), []);
  const med = rollVehicleLoot('ambulance', () => 0.7);
  assert.ok(med.length === 1);
  assert.ok(['bandage', 'medkit', 'ethyl_alcohol', 'purified_water', 'water_tabs'].includes(med[0].itemId));

  assert.deepEqual(rollCampsiteLoot(() => 0.2), []);
  const camp = rollCampsiteLoot(() => 0.8);
  assert.ok(camp.length === 1);
});

test('water purification recipes work without fire using carbon_filter or water_tabs', () => {
  const p = createEmptyPlayer(0, 0);
  addItemToInventory(p, 'dirty_water', 2);
  addItemToInventory(p, 'carbon_filter', 1);
  addItemToInventory(p, 'water_tabs', 1);

  const filterRec = RECIPE_DEFS.find((r) => r.id === 'craft_purify_filter')!;
  const tabsRec = RECIPE_DEFS.find((r) => r.id === 'craft_purify_tabs')!;
  const unlocked = new Set<string>();

  assert.equal(canCraftRecipe(p, filterRec, unlocked, false), true);
  assert.equal(craftRecipe(p, filterRec, unlocked, false), true);
  assert.equal(canCraftRecipe(p, tabsRec, unlocked, false), true);
  assert.equal(craftRecipe(p, tabsRec, unlocked, false), true);
  const purified = p.hotbar.find((s) => s?.itemId === 'purified_water');
  assert.equal(purified?.count, 2);
});

test('generateWorld creates dense abandoned city blocks and spawns player safely inside starter house with kit (no flashlight)', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);

  // Much denser city across the 16 zones
  assert.ok(world.buildings.length >= 220, `Expected >= 220 buildings, got ${world.buildings.length}`);
  const starterZoneBldgs = world.buildings.filter((b) => b.zoneId === 'NW-NW');
  assert.ok(starterZoneBldgs.length >= 20, `Expected >= 20 buildings in NW-NW city, got ${starterZoneBldgs.length}`);
  const starterTypes = new Set(starterZoneBldgs.map((b) => b.type));
  for (const required of ['house', 'apartment', 'kiosk', 'pharmacy', 'supermarket', 'police', 'hospital', 'workshop', 'warehouse', 'blacksmith']) {
    assert.ok(starterTypes.has(required as never), `Missing urban building type ${required} in starter zone`);
  }

  // Player spawns safely inside starter house with closed unlocked door and TV
  const starterHouse = world.buildings.find((b) => b.id === world.starterHouseId);
  assert.ok(starterHouse, 'Starter house must exist');
  assert.equal(starterHouse.isStarterHouse, true);
  assert.equal(isInsideBuilding(world.spawnX, world.spawnY, starterHouse), true);
  const frontDoor = starterHouse.doors[0];
  assert.equal(frontDoor.open, false);
  assert.equal(Boolean(frontDoor.locked), false);
  assert.equal(Boolean(frontDoor.alarmed), false);
  assert.ok(starterHouse.furniture.some((f) => f.kind === 'tv'));

  // Zero zombies inside starter house
  for (const z of world.zombies) {
    assert.equal(isInsideBuilding(z.x, z.y, starterHouse), false);
  }

  // Starter kit includes backpack, pocket_knife, canned_beans (NO flashlight!)
  const kitIds = world.starterKit.map((k) => k.itemId);
  assert.ok(kitIds.includes('backpack'));
  assert.ok(kitIds.includes('pocket_knife'));
  assert.ok(kitIds.includes('canned_beans'));
  assert.equal(kitIds.includes('flashlight' as never), false);
  for (const k of world.starterKit) {
    assert.equal(isInsideBuilding(k.x, k.y, starterHouse), true);
  }
});

test('exterior props, flora, vehicles, campsites, and obstacles NEVER spawn inside buildings or block doors', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);

  // Every flora item strictly outside every building footprint (margin >= 40)
  for (const fl of world.flora) {
    assert.equal(
      isInsideAnyBuilding(fl.x, fl.y, world.buildings, 40),
      false,
      `Flora ${fl.kind} (${fl.x}, ${fl.y}) spawned inside or too close to a building`
    );
    assert.equal(
      isBlockingAnyDoor(fl.x, fl.y, world.buildings, 62),
      false,
      `Flora ${fl.kind} (${fl.x}, ${fl.y}) blocks a building door`
    );
  }

  // Every tree, pine, crate, dumpster, and vehicle strictly outside buildings
  const vehicles = world.props.filter((p) => p.kind === 'scrap_car');
  assert.ok(vehicles.length >= 60, `Expected plenty of road vehicles across city, got ${vehicles.length}`);

  for (const p of world.props) {
    if (p.kind === 'streetlight' || p.kind === 'bench') continue;
    const minMargin = p.kind === 'dumpster' ? 20 : 40;
    assert.equal(
      isInsideAnyBuilding(p.x, p.y, world.buildings, minMargin),
      false,
      `Prop ${p.kind} (${p.x}, ${p.y}) overlaps a building`
    );
    assert.equal(
      isBlockingAnyDoor(p.x, p.y, world.buildings, 58),
      false,
      `Prop ${p.kind} (${p.x}, ${p.y}) blocks a doorway`
    );
  }

  // Every vehicle strictly on/adjacent to an asphalt road (never in random grass/forests)
  for (const v of vehicles) {
    const onRoad = world.roads.some(
      (r) => v.x >= r.x - 10 && v.x <= r.x + r.w + 10 && v.y >= r.y - 10 && v.y <= r.y + r.h + 10
    );
    assert.equal(onRoad, true, `Vehicle (${v.x}, ${v.y}) must spawn on a road, not random grass/forest`);
  }

  // Every campsite (center, fire, crate, and all tents) strictly outside buildings and roads
  for (const c of world.campsites) {
    assert.equal(isInsideAnyBuilding(c.x, c.y, world.buildings, 50), false, `Campsite center inside building`);
    assert.equal(isInsideAnyBuilding(c.fireX, c.fireY, world.buildings, 50), false, `Campsite fire inside building`);
    assert.equal(isInsideAnyBuilding(c.crateX, c.crateY, world.buildings, 50), false, `Campsite crate inside building`);
    for (const t of c.tents) {
      assert.equal(isInsideAnyBuilding(t.x, t.y, world.buildings, 40), false, `Tent inside building`);
    }
  }

  // Exterior obstacles (except intentionally attached secret_wall/fuse_box) strictly outside buildings
  for (const obs of world.obstacles) {
    if (obs.kind === 'secret_wall' || obs.kind === 'fuse_box') continue;
    assert.equal(
      isInsideAnyBuilding(obs.x, obs.y, world.buildings, 36),
      false,
      `Obstacle ${obs.kind} (${obs.x}, ${obs.y}) overlaps a building`
    );
  }
});

test('findDoorwayStep with alwaysExitWhenInside routes multi-room NPCs cleanly through reachable doors to exterior', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);
  const starterHouse = world.buildings.find((b) => b.id === world.starterHouseId)!;

  // 1. Even with the exterior door already OPEN, an indoor NPC heading outside MUST get an exit waypoint outside the building
  const extDoor = starterHouse.doors[0];
  extDoor.open = true;
  const wp = getDoorExitPoint(extDoor, starterHouse);
  assert.equal(wp.isExterior, true);
  assert.equal(isInsideBuilding(wp.outsideX, wp.outsideY, starterHouse), false, 'Door outsideX/Y must sit outside building');

  const livingStep = findDoorwayStep(world.spawnX, world.spawnY, world.spawnX, world.spawnY + 500, [starterHouse], true);
  assert.ok(livingStep, 'Living room NPC heading outside must get doorway step even when door is open');
  assert.equal(livingStep.door.id, extDoor.id);
  assert.equal(isInsideBuilding(livingStep.outsideX, livingStep.outsideY, starterHouse), false);

  // 2. An NPC stuck in the back bedroom (separated by interior partition wall) MUST target the interior bedroom door first
  const bedX = starterHouse.x + 80;
  const bedY = starterHouse.y + 70;
  const bedStep = findDoorwayStep(bedX, bedY, bedX, bedY + 500, [starterHouse], true);
  assert.ok(bedStep, 'Bedroom NPC must find reachable doorway');
  assert.equal(bedStep.isExterior, false, 'Bedroom NPC must exit through interior partition door before exterior door');
});

test('canSpawnAt strictly rejects vegetation on roads/sidewalks/buildings/doors and enforces asphalt-only vehicles', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);
  const maskCtx: SpawnMaskContext = {
    roads: world.roads,
    plazas: world.plazas,
    buildings: world.buildings,
    waterBodies: world.waterBodies,
    bridges: world.bridges,
  };

  const road = world.roads[0];
  // Asphalt center & sidewalk (16px past road edge) must reject vegetation
  assert.equal(canSpawnAt(road.x + road.w * 0.5, road.y + road.h * 0.5, 24, 'vegetation', maskCtx), false);
  assert.equal(canSpawnAt(road.x + road.w * 0.5, road.y - 20, 24, 'vegetation', maskCtx), false);
  // Every single flora entity in generated world must pass its strict mask (ZERO bushes on roads/sidewalks!)
  for (const fl of world.flora) {
    if (fl.kind === 'reeds') {
      assert.equal(canSpawnAt(fl.x, fl.y, fl.radius, 'reeds', maskCtx), true, `Reeds (${fl.x}, ${fl.y}) failed reeds mask`);
    } else {
      assert.equal(
        isOnRoad(fl.x, fl.y, world.roads, 16 + fl.radius + 20),
        false,
        `Flora ${fl.kind} (${fl.x}, ${fl.y}, r=${fl.radius}) clipped road/sidewalk margin`
      );
      assert.equal(canSpawnAt(fl.x, fl.y, fl.radius, 'vegetation', maskCtx), true, `Flora ${fl.kind} (${fl.x}, ${fl.y}) failed vegetation mask`);
    }
  }

  // Every tree, pine, crate passes strict layer mask
  for (const p of world.props) {
    if (p.kind === 'tree' || p.kind === 'pine') {
      assert.equal(canSpawnAt(p.x, p.y, p.radius, 'vegetation', maskCtx), true, `Tree ${p.kind} (${p.x}, ${p.y}) failed mask`);
    } else if (p.kind === 'crate') {
      assert.equal(canSpawnAt(p.x, p.y, p.radius, 'prop', maskCtx), true, `Crate (${p.x}, ${p.y}) failed mask`);
    } else if (p.kind === 'scrap_car') {
      assert.equal(canSpawnAt(p.x, p.y, p.radius, 'vehicle', maskCtx), true, `Vehicle (${p.x}, ${p.y}) must be strictly inside asphalt road body`);
    }
  }
});

test('resolveEntityBuildingCollisions prevents passing through thin walls and closed doors while allowing open/broken doors', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);
  const house = world.buildings.find((b) => b.id === world.starterHouseId)!;
  const topWall = house.walls[0];
  const extDoor = house.doors[0];

  // Push entity straight into the center of a thin exterior wall -> must be ejected cleanly outside the wall
  const ent = { x: topWall.x + topWall.w * 0.5, y: topWall.y + topWall.h * 0.5, radius: 14 };
  const hitWall = resolveEntityBuildingCollisions(ent, [house]);
  assert.equal(hitWall, true);
  assert.ok(
    ent.y + ent.radius <= topWall.y + 0.01 || ent.y - ent.radius >= topWall.y + topWall.h - 0.01,
    `Entity should be ejected cleanly out of wall (y=${ent.y}, wall=[${topWall.y}, ${topWall.y + topWall.h}])`
  );

  // Closed door blocks entity solidly
  extDoor.open = false;
  extDoor.broken = false;
  const doorEnt = { x: extDoor.x + extDoor.w * 0.5, y: extDoor.y + extDoor.h * 0.5, radius: 14 };
  const hitClosedDoor = resolveEntityBuildingCollisions(doorEnt, [house]);
  assert.equal(hitClosedDoor, true, 'Closed door must collide solidly');

  // Open door lets entity pass freely
  extDoor.open = true;
  const openEnt = { x: extDoor.x + extDoor.w * 0.5, y: extDoor.y + extDoor.h * 0.5, radius: 14 };
  const hitOpenDoor = resolveEntityBuildingCollisions(openEnt, [house]);
  assert.equal(hitOpenDoor, false, 'Open door must allow free passage');

  // Broken door also lets entity pass freely
  extDoor.open = false;
  extDoor.broken = true;
  const brokenEnt = { x: extDoor.x + extDoor.w * 0.5, y: extDoor.y + extDoor.h * 0.5, radius: 14 };
  const hitBrokenDoor = resolveEntityBuildingCollisions(brokenEnt, [house]);
  assert.equal(hitBrokenDoor, false, 'Broken door must allow free passage');
});

test('jump physics and elevated platforms let jumping players stand on top while blocking ground-level zombies', () => {
  const p = createEmptyPlayer(100, 100);
  const platforms = [
    { id: 'pl1', kind: 'crates' as const, x: 80, y: 80, w: 80, h: 80, heightM: 0.72, zoneId: 'NW-NW' },
  ];

  // Ground-level entity cannot walk into side of platform
  assert.equal(isBlockedByPlatformSide(100, 100, 16, 0, platforms), true);
  assert.equal(getGroundHeightAt(100, 100, 16, 0, platforms), 0);

  // Trigger jump
  const start = stepPlayerVerticality(p, 0.016, 0, true);
  assert.equal(start.jumped, true);
  assert.equal(p.onGround, false);
  assert.ok(p.stamina < 100);

  // Step upwards until peak exceeds platform ledge
  let reachedTop = false;
  for (let i = 0; i < 30; i++) {
    stepPlayerVerticality(p, 0.02, 0, false);
    if (p.z >= 0.72) {
      reachedTop = true;
      break;
    }
  }
  assert.equal(reachedTop, true, `Jump peak should clear 0.72m crates, got z=${p.z}`);
  assert.equal(isBlockedByPlatformSide(100, 100, 16, p.z, platforms), false);
  assert.equal(getGroundHeightAt(100, 100, 16, p.z, platforms), 0.72);
});

test('crouch-only low passages block standing players/zombies but allow crouched players through', () => {
  const lowPassages = [
    { id: 'lp1', kind: 'vent_duct' as const, x: 100, y: 100, w: 100, h: 50, clearanceM: 1.0, topHeightM: 2.2, zoneId: 'NW-NW' },
  ];
  assert.equal(isBlockedByLowPassage(140, 125, 14, PLAYER_STAND_HEIGHT, 0, lowPassages, []), true);
  assert.equal(isBlockedByLowPassage(140, 125, 14, PLAYER_CROUCH_HEIGHT, 0, lowPassages, []), false);
});

test('breakable walls damage progressively and open either full walkway or low_crouch lintel hole', () => {
  const fullWall = {
    id: 'bw1', kind: 'cracked_brick' as const, x: 100, y: 100, w: 20, h: 80, hp: 100, maxHp: 100,
    openingType: 'full' as const, broken: false, zoneId: 'NW-NW',
  };
  const crouchWall = {
    id: 'bw2', kind: 'drywall' as const, x: 200, y: 100, w: 20, h: 80, hp: 60, maxHp: 60,
    openingType: 'low_crouch' as const, broken: false, zoneId: 'NW-NW',
  };

  assert.equal(isBlockedByBreakableWall(110, 140, 14, [fullWall]), true);
  assert.equal(damageBreakableWall(fullWall, 55).broke, false);
  assert.equal(fullWall.hp, 45);
  assert.equal(isBlockedByBreakableWall(110, 140, 14, [fullWall]), true);
  assert.equal(damageBreakableWall(fullWall, 60).broke, true);
  assert.equal(isBlockedByBreakableWall(110, 140, 14, [fullWall]), false);

  damageBreakableWall(crouchWall, 60);
  assert.equal(crouchWall.broken, true);
  // Broken 'low_crouch' wall blocks standing, allows crouched
  assert.equal(isBlockedByLowPassage(210, 140, 14, PLAYER_STAND_HEIGHT, 0, [], [crouchWall]), true);
  assert.equal(isBlockedByLowPassage(210, 140, 14, PLAYER_CROUCH_HEIGHT, 0, [], [crouchWall]), false);
});

test('stamina drains on sprint/spend, locks exhausted until 25%, and regenerates slower when hungry/thirsty', () => {
  const p = createEmptyPlayer(0, 0);
  // Drain to exhaustion
  for (let i = 0; i < 60; i++) {
    stepStamina(p, 0.1, true, true);
    if (p.exhausted) break;
  }
  assert.equal(p.exhausted, true);
  assert.equal(p.stamina, 0);
  assert.equal(spendStamina(p, 10), false);
  // Attempting to keep sprinting while exhausted must stay locked
  const locked = stepStamina(p, 0.2, true, true);
  assert.equal(locked.sprinting, false);
  assert.equal(p.exhausted, true);

  // Regen healthy vs starving
  const pHungry = createEmptyPlayer(0, 0);
  pHungry.stamina = 0;
  pHungry.exhausted = true;
  pHungry.hunger = 10;
  pHungry.thirst = 10;

  stepStamina(p, 0.5, false, false);
  stepStamina(pHungry, 0.5, false, false);
  assert.ok(p.stamina > pHungry.stamina, 'Healthy player must recover stamina faster than hungry/thirsty player');

  // Cannot sprint until >= 25%
  for (let i = 0; i < 30; i++) stepStamina(p, 0.1, false, false);
  assert.equal(p.exhausted, false);
  assert.ok(p.stamina >= 25);
});

test('generateWorld excludes sledgehammer from starter house and spawns it via exploration pools', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);

  assert.equal(world.starterKit.some((k) => (k.itemId as string) === 'sledgehammer'), false, 'Starter kit MUST NOT include sledgehammer');
  assert.equal(world.starterKit.some((k) => (k.itemId as string) === 'flashlight'), false, 'Starter kit MUST NOT include flashlight');
  assert.ok(world.starterKit.some((k) => k.itemId === 'backpack'), 'Starter kit must include backpack');
  assert.ok(world.starterKit.some((k) => k.itemId === 'pocket_knife'), 'Starter kit must include pocket_knife');
  assert.ok(world.starterKit.some((k) => k.itemId === 'canned_beans'), 'Starter kit must include canned_beans');
  assert.ok(ITEM_DEFS.sledgehammer, 'sledgehammer item definition must exist');
  assert.equal(TOOL_MODES.sledgehammer?.length, 5, 'sledgehammer must have 5 modes');
  assert.ok(world.platforms.length >= 20, `Expected climbable platforms across zones, got ${world.platforms.length}`);
  assert.ok(world.lowPassages.length >= 16, `Expected crouch passages across zones, got ${world.lowPassages.length}`);
  assert.ok(world.breakableWalls.length >= 16, `Expected breakable walls across zones, got ${world.breakableWalls.length}`);

  // Confirm sledgehammer can actually drop from smithy, hardware, or cargo_truck exploration
  let foundInSmithy = false;
  let foundInHardware = false;
  let foundInTruck = false;
  for (let i = 0; i < 600; i++) {
    let s = (i + 1) * 9301;
    const rng = () => {
      s = (s * 49297 + 233280) % 233280;
      return s / 233280;
    };
    if (rollLootPool('smithy', true, rng).some((d) => d.itemId === 'sledgehammer')) foundInSmithy = true;
    if (rollLootPool('hardware', true, rng).some((d) => d.itemId === 'sledgehammer')) foundInHardware = true;
    if (rollVehicleLoot('cargo_truck', rng).some((d) => d.itemId === 'sledgehammer')) foundInTruck = true;
  }
  assert.ok(foundInSmithy, 'sledgehammer must be lootable in herrerías (smithy)');
  assert.ok(foundInHardware, 'sledgehammer must be lootable in talleres/depósitos (hardware)');
  assert.ok(foundInTruck, 'sledgehammer must be lootable in camiones de carga (cargo_truck)');

  // Confirm breaking a wall removes its collision block
  const testWall = { ...world.breakableWalls[0], hp: 60, maxHp: 60, broken: false, openingType: 'full' as const };
  const wx = testWall.x + testWall.w * 0.5;
  const wy = testWall.y + testWall.h * 0.5;
  assert.equal(isBlockedByBreakableWall(wx, wy, 14, [testWall]), true);
  const dmgRes = damageBreakableWall(testWall, 60);
  assert.equal(dmgRes.broke, true);
  assert.equal(isBlockedByBreakableWall(wx, wy, 14, [testWall]), false);
});

test('multi-floor city buildings include stairwells, balconies, and 2-4 stories in downtown', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);

  const starter = world.buildings.find((b) => b.id === world.starterHouseId)!;
  assert.equal(starter.floors, 2, 'Starter house should be 2 stories');
  assert.ok(starter.stairwells && starter.stairwells.length === 1, 'Starter house must have 1 interior stairwell');
  assert.ok(starter.balcony, 'Starter house must have an exterior balcony');

  const multi = world.buildings.filter((b) => (b.floors ?? 1) >= 2);
  assert.ok(multi.length >= 40, `Expected plenty of multi-floor urban buildings, got ${multi.length}`);
  for (const b of multi) {
    assert.ok(b.stairwells && b.stairwells.length === (b.floors ?? 1) - 1, `Building ${b.type} missing stairwells for all floors`);
  }

  const tall = world.buildings.filter((b) => (b.floors ?? 1) >= 3);
  assert.ok(tall.length >= 10, `Expected 3-4 story urban buildings (apartments/hospital), got ${tall.length}`);
});

test('resolveVerticalPhysics handles stairwell ramps, slab cutouts, balconies, and permanent ceilings', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);
  const b = world.buildings.find((x) => x.id === world.starterHouseId)!;
  const st = b.stairwells![0];

  // Ramp interpolates smoothly 0m -> 3.4m
  assert.ok(Math.abs(getStairwellHeightAt(st.x + st.w * 0.5, st.y, st) - 0) < 0.05);
  assert.ok(Math.abs(getStairwellHeightAt(st.x + st.w * 0.5, st.y + st.h * 0.5, st) - BUILDING_FLOOR_HEIGHT_M * 0.5) < 0.05);
  assert.ok(Math.abs(getStairwellHeightAt(st.x + st.w * 0.5, st.y + st.h, st) - BUILDING_FLOOR_HEIGHT_M) < 0.05);

  // Permanent ceiling blocks jumping through floor 0 roof, EXCEPT inside stairwell opening
  const ceilingInRoom = getInteriorCeilingAt(b.x + 80, b.y + 80, 0, [b]);
  assert.equal(ceilingInRoom, BUILDING_FLOOR_HEIGHT_M - BUILDING_SLAB_THICKNESS_M);
  const ceilingInStairs = getInteriorCeilingAt(st.x + st.w * 0.5, st.y + st.h * 0.5, 0, [b]);
  assert.equal(ceilingInStairs, undefined);

  // Walking on upper slab at floor 1 stays elevated; walking over stairwell hole drops onto ramp
  const slabSurface = getMultiFloorSurfaceAt(b.x + 80, b.y + 80, 14, BUILDING_FLOOR_HEIGHT_M, [b], []);
  assert.equal(slabSurface, BUILDING_FLOOR_HEIGHT_M);
  const holeSurface = getMultiFloorSurfaceAt(st.x + st.w * 0.5, st.y + st.h * 0.5, 14, BUILDING_FLOOR_HEIGHT_M, [b], []);
  assert.ok(holeSurface < BUILDING_FLOOR_HEIGHT_M, `Expected stairwell cutout drop, got ${holeSurface}`);

  // Walking onto balcony stays at floor 1 height; jumping inside room clamps below permanent ceiling
  const bal = b.balcony!;
  assert.equal(
    getMultiFloorSurfaceAt(bal.x + bal.w * 0.5, bal.y + bal.h * 0.5, 14, BUILDING_FLOOR_HEIGHT_M, [b], []),
    BUILDING_FLOOR_HEIGHT_M
  );
  const p = createEmptyPlayer(b.x + 80, b.y + 80);
  const v = resolveVerticalPhysics(p, 0.05, [b], [], true);
  assert.equal(v.jumped, true);
  assert.ok(p.z + p.colliderHeight <= BUILDING_FLOOR_HEIGHT_M - BUILDING_SLAB_THICKNESS_M + 0.01);
});

test('isBlockedByBuildingWall3D prevents jumping over solid 3.4m walls even while airborne', () => {
  const zones = createInitialMicroZones();
  const world = generateWorld(zones, 42069);
  const b = world.buildings.find((x) => x.id === world.starterHouseId)!;
  const solidNorthWall = b.walls[0];
  // Trying to pass through north wall at mid-jump height (z = 1.4m) MUST still be blocked
  assert.equal(
    isBlockedByBuildingWall3D(solidNorthWall.x + 40, solidNorthWall.y + solidNorthWall.h * 0.5, 14, 1.4, PLAYER_STAND_HEIGHT, b),
    true
  );
  // Above full 2-story roofline (z = 7.0m), wall no longer blocks
  assert.equal(
    isBlockedByBuildingWall3D(solidNorthWall.x + 40, solidNorthWall.y + solidNorthWall.h * 0.5, 14, 7.0, PLAYER_STAND_HEIGHT, b),
    false
  );
});


