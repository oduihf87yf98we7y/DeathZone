export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type ActiveOverlay = 'none' | 'inventory' | 'crafting' | 'map' | 'community' | 'controls';

export type ItemCategory =
  | 'tool'
  | 'food'
  | 'drink'
  | 'construction'
  | 'crafting'
  | 'weapon'
  | 'ammo'
  | 'medical'
  | 'valuable'
  | 'gear'
  | 'structure';

export type ToolItemId =
  | 'flashlight'
  | 'axe'
  | 'pocket_knife'
  | 'swiss_knife'
  | 'hammer'
  | 'flat_screwdriver'
  | 'phillips_screwdriver'
  | 'wrench'
  | 'crowbar'
  | 'pliers'
  | 'hand_saw'
  | 'hacksaw'
  | 'shovel'
  | 'pickaxe'
  | 'scissors'
  | 'utility_knife'
  | 'lug_wrench'
  | 'adjustable_wrench'
  | 'tape_measure'
  | 'spirit_level'
  | 'welder'
  | 'multimeter'
  | 'whistle'
  | 'lighter'
  | 'matches';

export type FoodItemId =
  | 'canned_beans'
  | 'canned_tuna'
  | 'canned_soup'
  | 'canned_peaches'
  | 'canned_meat'
  | 'canned_peas'
  | 'canned_corn'
  | 'dry_pasta'
  | 'white_rice'
  | 'cereal_bar'
  | 'crackers'
  | 'sweet_cookies'
  | 'chocolate_bar'
  | 'raw_meat'
  | 'cooked_meat'
  | 'apple'
  | 'banana'
  | 'orange'
  | 'bread_loaf'
  | 'jam_jar'
  | 'peanut_butter'
  | 'potato_chips'
  | 'nuts_mix'
  | 'cheese_block'
  | 'mre_ration';

export type DrinkItemId =
  | 'water_bottle'
  | 'water_jug'
  | 'canteen'
  | 'dirty_water'
  | 'purified_water'
  | 'cola_soda'
  | 'lemon_soda'
  | 'orange_juice'
  | 'apple_juice'
  | 'sports_drink'
  | 'energy_drink'
  | 'uht_milk'
  | 'powdered_milk'
  | 'instant_coffee'
  | 'tea_bags'
  | 'broth_cubes'
  | 'tonic_water'
  | 'sparkling_water'
  | 'protein_shake'
  | 'drinkable_yogurt'
  | 'lemonade'
  | 'electrolytes'
  | 'iced_tea'
  | 'canned_beer'
  | 'wine_bottle';

export type ConstructionItemId =
  | 'wood_logs'
  | 'wood_planks'
  | 'reinforced_beams'
  | 'nails'
  | 'screws'
  | 'nuts_washers'
  | 'metal_hinges'
  | 'sheet_metal'
  | 'steel_plates'
  | 'bricks'
  | 'cement_bag'
  | 'sand'
  | 'gravel_stone'
  | 'barbed_wire'
  | 'wire_mesh'
  | 'pvc_pipes'
  | 'iron_pipes'
  | 'acrylic_glass'
  | 'electrical_tape'
  | 'duct_tape'
  | 'waterproof_tarp'
  | 'rope'
  | 'paint_varnish'
  | 'padlock'
  | 'drywall';

export type CraftingItemId =
  | 'scrap'
  | 'cloth_scraps'
  | 'leather'
  | 'rubber'
  | 'recycled_plastic'
  | 'copper_wire'
  | 'electronics'
  | 'batteries'
  | 'car_battery'
  | 'metal_springs'
  | 'gears'
  | 'gunpowder'
  | 'empty_casings'
  | 'ethyl_alcohol'
  | 'industrial_glue'
  | 'motor_oil'
  | 'gasoline'
  | 'charcoal'
  | 'feathers'
  | 'arrowheads'
  | 'wooden_shafts'
  | 'heavy_elastics'
  | 'carbon_filter'
  | 'broken_glass'
  | 'needle_thread';

export type ExtraItemId =
  | 'pistol'
  | 'rifle'
  | 'crossbow'
  | 'reinforced_axe'
  | 'spiked_bat'
  | 'sledgehammer'
  | 'molotov'
  | 'ammo'
  | 'rifle_ammo'
  | 'arrows'
  | 'medkit'
  | 'bandage'
  | 'water_tabs'
  | 'wallet'
  | 'phone'
  | 'coins'
  | 'backpack'
  | 'wood_fence'
  | 'reinforced_wall'
  | 'brick_wall'
  | 'wood_door'
  | 'metal_gate_struct'
  | 'wire_fence'
  | 'shelter_roof'
  | 'campfire'
  | 'barbed_barricade'
  | 'trench'
  | 'storage_chest'
  | 'lantern_tower';

export type ItemId =
  | ToolItemId
  | FoodItemId
  | DrinkItemId
  | ConstructionItemId
  | CraftingItemId
  | ExtraItemId;

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  maxStack: number;
  weight: number;
  description: string;
  color: string;
  accent: string;
  rarity: 'common' | 'uncommon' | 'rare';
  damage?: number;
  range?: number;
  cooldown?: number;
  ammoType?: 'ammo' | 'rifle_ammo' | 'arrows';
  noiseRadius?: number;
  treeBonus?: number;
  requiresCanOpener?: boolean;
  cookable?: boolean;
  riskRaw?: boolean;
  healHp?: number;
  restoreHunger?: number;
  restoreThirst?: number;
  reduceStress?: number;
  cureSick?: boolean;
  stopBleeding?: boolean;
  maxDurability?: number;
  structureType?:
    | 'fence'
    | 'wall'
    | 'brick_wall'
    | 'wood_door'
    | 'metal_gate'
    | 'wire_fence'
    | 'roof'
    | 'campfire'
    | 'barbed'
    | 'trench'
    | 'chest'
    | 'lantern';
}

export interface ToolModeDef {
  id: string;
  label: string;
  hint: string;
}

export interface InventorySlot {
  itemId: ItemId;
  count: number;
  durability?: number;
  maxDurability?: number;
}

export interface RecipeDef {
  id: string;
  resultId: ItemId;
  resultCount: number;
  name: string;
  category: 'base' | 'weapons' | 'survival' | 'kitchen';
  requiresBlueprint: boolean;
  requiresFire?: boolean;
  blueprintTier?: number;
  ingredients: Array<{ itemId: ItemId; count: number }>;
}

export interface TradeOffer {
  id: string;
  title: string;
  regionName: string;
  give: Array<{ itemId: ItemId; count: number }>;
  receive: Array<{ itemId: ItemId; count: number }>;
  minClearedZones: number;
}

export type MacroRegionId = 'NW' | 'NE' | 'SW' | 'SE';

export interface MacroRegionDef {
  id: MacroRegionId;
  name: string;
  subtitle: string;
  themeColor: string;
  groundColor: string;
  dangerBase: number;
}

export interface MicroZoneState {
  id: string;
  col: number;
  row: number;
  macroId: MacroRegionId;
  name: string;
  dangerLevel: number;
  resourceDensity: 'Baja' | 'Media' | 'Alta' | 'Extrema';
  x: number;
  y: number;
  width: number;
  height: number;
  zombiesKilled: number;
  targetKills: number;
  cleared: boolean;
  discovered: boolean;
  blacksmithDiscovered: boolean;
  blueprintClaimed: boolean;
  smithyX: number;
  smithyY: number;
}

export type BuildingType =
  | 'house'
  | 'apartment'
  | 'hospital'
  | 'police'
  | 'supermarket'
  | 'blacksmith'
  | 'kiosk'
  | 'pharmacy'
  | 'workshop'
  | 'warehouse';

export interface WallSegment {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DoorObj {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  horizontal: boolean;
  open: boolean;
  locked?: boolean;
  welded?: boolean;
  alarmed?: boolean;
  alarmDisarmed?: boolean;
  alarmInspected?: boolean;
  hp?: number;
  maxHp?: number;
  broken?: boolean;
  bashFlash?: number;
  isExterior?: boolean;
  outsideX?: number;
  outsideY?: number;
  insideX?: number;
  insideY?: number;
}

export type FurnitureKind =
  | 'bed'
  | 'sofa'
  | 'table'
  | 'fridge'
  | 'counter'
  | 'gurney'
  | 'med_shelf'
  | 'desk'
  | 'tactical_box'
  | 'register'
  | 'shelf'
  | 'forge'
  | 'anvil'
  | 'scrap_rack'
  | 'blueprint_table'
  | 'toilet'
  | 'sink'
  | 'tv';

export type LootPoolType =
  | 'house'
  | 'kitchen'
  | 'medical'
  | 'police'
  | 'food'
  | 'smithy'
  | 'hardware'
  | 'electronics'
  | 'blueprint'
  | 'none';

export interface FurnitureObj {
  id: string;
  kind: FurnitureKind;
  x: number;
  y: number;
  w: number;
  h: number;
  lootable: boolean;
  looted: boolean;
  disassembled?: boolean;
  lootPool: LootPoolType;
}

export interface StairwellDef {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: 'n' | 's' | 'e' | 'w';
  fromFloor: number;
  toFloor: number;
}

export interface BalconyDef {
  x: number;
  y: number;
  w: number;
  h: number;
  floor: number;
}

export interface Building {
  id: string;
  type: BuildingType;
  label: string;
  zoneId: string;
  zoneKind?: 'downtown' | 'residential' | 'industrial' | 'outskirts';
  floors?: number;
  stairwells?: StairwellDef[];
  balcony?: BalconyDef;
  x: number;
  y: number;
  w: number;
  h: number;
  roofColor: string;
  floorColor: string;
  roofAlpha: number;
  walls: WallSegment[];
  doors: DoorObj[];
  windows: Array<{ x: number; y: number; w: number; h: number; barred?: boolean; floor?: number }>;
  furniture: FurnitureObj[];
  isStarterHouse?: boolean;
}

export type VehicleType = 'sedan' | 'pickup' | 'van' | 'ambulance' | 'police_car' | 'cargo_truck';

export interface WorldProp {
  id: string;
  kind: 'tree' | 'pine' | 'scrap_car' | 'crate' | 'streetlight' | 'dumpster' | 'bench';
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  depleted: boolean;
  scale?: number;
  variant?: number;
  // Interactive vehicle state
  vehicleType?: VehicleType;
  vehicleColor?: string;
  vehicleAngle?: number;
  alarmArmed?: boolean;
  alarmInspected?: boolean;
  doorForced?: boolean;
  tiresTaken?: boolean;
  engineDismantled?: boolean;
  batteryTaken?: boolean;
  fuelTaken?: boolean;
}

export interface WaterPoint {
  x: number;
  y: number;
}

export interface WaterBody {
  id: string;
  kind: 'river' | 'lake';
  // For rivers: polyline with width
  points?: WaterPoint[];
  width?: number;
  // For lakes: ellipse
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  angle?: number;
}

export interface Bridge {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'wood' | 'concrete' | 'ford';
  orientation: 'h' | 'v';
}

export interface DecorFlora {
  id: string;
  kind: 'dense_bush' | 'tall_grass' | 'fallen_log' | 'dry_flower' | 'small_rock' | 'reeds';
  x: number;
  y: number;
  radius: number;
  angle: number;
  color: string;
  scale: number;
}

export interface CampsiteTent {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  color: string;
  torn: boolean;
  looted: boolean;
}

export interface Campsite {
  id: string;
  zoneId: string;
  x: number;
  y: number;
  fireX: number;
  fireY: number;
  fireLit: boolean;
  fireFuel: number;
  tents: CampsiteTent[];
  crateX: number;
  crateY: number;
  crateLooted: boolean;
  logAngles: number[];
}

export type ObstacleKind =
  | 'padlock_gate'
  | 'metal_gate'
  | 'wire_mesh'
  | 'cracked_wall'
  | 'secret_wall'
  | 'cardboard_box'
  | 'military_crate'
  | 'rubble_pile'
  | 'dig_spot'
  | 'stone_rock'
  | 'bush_pile'
  | 'fuse_box'
  | 'electric_trap'
  | 'broken_radio'
  | 'generator'
  | 'water_pipe'
  | 'gas_puddle'
  | 'fire_patch'
  | 'corpse_pile';

export interface WorldObstacle {
  id: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  solid: boolean;
  resolved: boolean;
  discovered?: boolean;
  powered?: boolean;
  armed?: boolean;
  life?: number;
  zoneId: string;
}

export type PlatformKind = 'crates' | 'scaffold' | 'balcony' | 'low_roof' | 'low_wall';

export interface PlatformChest {
  itemId: ItemId;
  count: number;
  looted: boolean;
}

export interface ElevationPlatform {
  id: string;
  kind: PlatformKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Physical top height in meters (player climbs/jumps onto top if jump clears heightM - 0.35m) */
  heightM: number;
  zoneId: string;
  chest?: PlatformChest;
}

export type LowPassageKind = 'vent_duct' | 'raised_gate' | 'wall_hole' | 'under_frame';

export interface LowPassage {
  id: string;
  kind: LowPassageKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Maximum standing clearance in meters. Blocked while standing (> clearanceM), passable crouched! */
  clearanceM: number;
  topHeightM: number;
  zoneId: string;
}

export type BreakableWallKind = 'cracked_brick' | 'drywall' | 'weak_wall';

export interface BreakableWall {
  id: string;
  buildingId?: string;
  kind: BreakableWallKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  /** 'full' opens a complete walkway; 'low_crouch' leaves a lintel requiring crouch to pass through */
  openingType: 'full' | 'low_crouch';
  broken: boolean;
  zoneId: string;
}

export interface PlayerStructure {
  id: string;
  kind:
    | 'fence'
    | 'wall'
    | 'brick_wall'
    | 'wood_door'
    | 'metal_gate'
    | 'wire_fence'
    | 'roof'
    | 'campfire'
    | 'barbed'
    | 'trench'
    | 'chest'
    | 'lantern';
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  lit?: boolean;
  fuelTimer?: number;
  isOpen?: boolean;
  roofAlpha?: number;
  items?: InventorySlot[];
}

export type ZombieKind = 'basic' | 'worker' | 'mutant';
export type WorkerProfession = 'police' | 'firefighter' | 'military' | 'medic' | 'chef' | 'mason';

export type ZombieHairStyle = 'bald' | 'short' | 'long' | 'cap';
export type ZombieFaceVariant = 'cross' | 'hollow' | 'snarl';

export interface Zombie {
  id: string;
  kind: ZombieKind;
  profession?: WorkerProfession;
  zoneId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  skinColor: string;
  shirtColor: string;
  hairStyle: ZombieHairStyle;
  hairColor: string;
  faceVariant: ZombieFaceVariant;
  state: 'patrol' | 'alert' | 'investigating' | 'chase' | 'bashing' | 'windup' | 'recover' | 'ko';
  stateTimer: number;
  patrolAngle: number;
  patrolTimer: number;
  walkPhase: number;
  hitFlash: number;
  koTimer: number;
  attackCooldown: number;
  attractX?: number;
  attractY?: number;
  attractTimer: number;
  lastKnownX?: number;
  lastKnownY?: number;
  investigateTimer?: number;
  noisePriority?: number;
  targetDoorId?: string;
  bashTimer?: number;
  homeX: number;
  homeY: number;
  z?: number;
  deathTimer?: number;
  attackAnim?: number;
  animSeed?: number;
}

export type SurvivorOrder = 'defend' | 'follow' | 'attack' | 'work';

export interface Survivor {
  id: string;
  name: string;
  role: 'Recolector' | 'Constructor' | 'Centinela';
  zoneId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  recruited: boolean;
  scared: boolean;
  aiOrder: SurvivorOrder;
  shirtColor: string;
  hairColor: string;
  walkPhase: number;
  workTimer: number;
  attackCooldown: number;
  homeX: number;
  homeY: number;
  statusBubble: string;
  replyTimer?: number;
  taskState?: 'idle' | 'move_tree' | 'chop' | 'return_base' | 'repair' | 'patrol';
  targetPropId?: string;
  targetDoorId?: string;
  patrolAngle?: number;
  patrolTimer?: number;
  swingTimer?: number;
  carryingWood?: number;
  exitBuildingId?: string;
  exitDoorId?: string;
  exitDoorX?: number;
  exitDoorY?: number;
  stuckTimer?: number;
  lastX?: number;
  lastY?: number;
  slideDir?: number;
}

export interface GroundLoot {
  id: string;
  x: number;
  y: number;
  itemId: ItemId;
  count: number;
  bobPhase: number;
}

export interface Projectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  maxLife: number;
  kind: 'bullet' | 'rifle_bullet' | 'arrow' | 'phone' | 'molotov' | 'match';
  fromPlayer: boolean;
  piercing?: boolean;
  rot?: number;
}

export type NoiseType =
  | 'phone'
  | 'alarm'
  | 'gun'
  | 'rifle'
  | 'door_break'
  | 'door_bash'
  | 'tool'
  | 'glass'
  | 'stealth'
  | 'run'
  | 'demolition'
  | 'whistle'
  | 'explosion';

export interface ActiveNoiseBeacon {
  x: number;
  y: number;
  radius: number;
  type: 'alarm' | 'phone';
  pulseTimer: number;
  pulseInterval: number;
  pulsesLeft: number;
  color: string;
}

export interface SoundWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color?: string;
  type?: NoiseType;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  hp: number;
  maxHp: number;
  hunger: number;
  thirst: number;
  stress: number;
  bleeding: boolean;
  sick: boolean;
  flashlightBattery: number; // 0..100
  flashlightOn: boolean;
  lighterLitTimer: number;
  toolModeIdx: number; // 0..4
  crossbowCharge: number; // 0..1
  zoomActive: boolean;
  hasBackpack: boolean;
  selectedHotbar: number;
  hotbar: Array<InventorySlot | null>;
  backpack: Array<InventorySlot | null>;
  walkPhase: number;
  attackTimer: number;
  attackDuration: number;
  attackHitApplied: boolean;
  hitFlash: number;
  stepDist: number;
  expression: 'normal' | 'angry' | 'tired' | 'scared';
  // 3D Verticality, Crouch & Stamina
  z: number;
  vz: number;
  onGround: boolean;
  peakFallSpeed: number;
  isCrouching: boolean;
  crouchT: number; // 0 = standing (1.7m), 1 = crouched (0.85m)
  colliderHeight: number; // meters
  isSprinting: boolean;
  stamina: number; // 0..100
  maxStamina: number;
  exhausted: boolean;
  exhaustTimer: number;
  // First-person viewmodel & animation impulses
  shoveTimer?: number;
  useAnimTimer?: number;
  landBounce?: number;
}

export interface GameStats {
  daysSurvived: number;
  zombiesKilled: number;
  zonesCleared: number;
  survivorsRecruited: number;
  blueprintsUnlocked: number;
  itemsCrafted: number;
}

export interface SaveData {
  version: number;
  savedAt: number;
  timeOfDay: number;
  dayCount: number;
  baseX: number;
  baseY: number;
  player: {
    x: number;
    y: number;
    hp: number;
    hunger: number;
    thirst: number;
    stress?: number;
    bleeding?: boolean;
    sick?: boolean;
    flashlightBattery?: number;
    flashlightOn?: boolean;
    hasBackpack: boolean;
    selectedHotbar: number;
    hotbar: Array<InventorySlot | null>;
    backpack: Array<InventorySlot | null>;
  };
  unlockedRecipes: string[];
  structures: PlayerStructure[];
  zones: Array<{
    id: string;
    zombiesKilled: number;
    cleared: boolean;
    discovered?: boolean;
    blacksmithDiscovered: boolean;
    blueprintClaimed: boolean;
  }>;
  exploredFogCells?: number[];
  recruitedSurvivors: Array<{
    id: string;
    name: string;
    role: 'Recolector' | 'Constructor' | 'Centinela';
    aiOrder?: SurvivorOrder;
    x: number;
    y: number;
    shirtColor: string;
    hairColor: string;
  }>;
  lootedFurnitureIds: string[];
  disassembledFurnitureIds?: string[];
  openedDoorIds: string[];
  brokenDoorIds?: string[];
  inspectedDoorIds?: string[];
  resolvedObstacleIds?: string[];
  brokenWallIds?: string[];
  damagedWalls?: Record<string, number>;
  lootedPlatformChestIds?: string[];
  lootedTentIds?: string[];
  lootedCampCrateIds?: string[];
  litCampfireIds?: string[];
  communityWoodStored?: number;
  stats: GameStats;
}
