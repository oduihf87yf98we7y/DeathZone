import {
  BreakableWall,
  Bridge,
  Building,
  DecorFlora,
  DoorObj,
  ElevationPlatform,
  InventorySlot,
  ItemId,
  LootPoolType,
  LowPassage,
  MacroRegionDef,
  MicroZoneState,
  NoiseType,
  PlayerState,
  RecipeDef,
  SaveData,
  StairwellDef,
  TradeOffer,
  VehicleType,
  WaterBody,
  WorkerProfession,
  WorldProp,
  Zombie,
  ZombieKind,
} from './types';
import { ITEM_DEFS, RECIPE_DEFS, TOOL_MODES, TRADE_OFFERS } from './items';

export { ITEM_DEFS, RECIPE_DEFS, TOOL_MODES, TRADE_OFFERS };

export const WORLD_SIZE = 19200;
export const MICRO_ZONE_SIZE = 4800; // 4x4 grid = 16 huge micro-zones (4x area)
export const FOG_GRID_SIZE = 32; // 32x32 cells = 600x600px per fog cell
export const FOG_CELL_SIZE = WORLD_SIZE / FOG_GRID_SIZE;
export const HOTBAR_SIZE = 9;
export const BACKPACK_SIZE = 18;
export const SAVE_STORAGE_KEY = 'deadzone_refugio_save_v1';

export const MACRO_REGIONS: Record<'NW' | 'NE' | 'SW' | 'SE', MacroRegionDef> = {
  NW: {
    id: 'NW',
    name: 'Valle Ceniza',
    subtitle: 'Pueblo Residencial',
    themeColor: '#60A5FA',
    groundColor: '#3E463B',
    dangerBase: 1,
  },
  NE: {
    id: 'NE',
    name: 'Pinar Sombrío',
    subtitle: 'Bosque y Suburbios',
    themeColor: '#34D399',
    groundColor: '#313D31',
    dangerBase: 2,
  },
  SW: {
    id: 'SW',
    name: 'Distrito Ferro',
    subtitle: 'Gran Ciudad Industrial',
    themeColor: '#F59E0B',
    groundColor: '#3C4047',
    dangerBase: 3,
  },
  SE: {
    id: 'SE',
    name: 'Sector Bastión',
    subtitle: 'Complejo Militar y Hospitalario',
    themeColor: '#F87171',
    groundColor: '#373940',
    dangerBase: 4,
  },
};

const MICRO_NAMES: Record<string, { name: string; dangerOffset: number; density: MicroZoneState['resourceDensity'] }> = {
  'NW-NW': { name: 'Barrio Roble Norte', dangerOffset: 0, density: 'Media' },
  'NW-NE': { name: 'Plaza del Reloj', dangerOffset: 0, density: 'Alta' },
  'NW-SW': { name: 'Avenida Sauce', dangerOffset: 0, density: 'Media' },
  'NW-SE': { name: 'Cruce Residencial', dangerOffset: 1, density: 'Alta' },

  'NE-NW': { name: 'Sendero del Guardabosques', dangerOffset: 0, density: 'Media' },
  'NE-NE': { name: 'Cabañas del Lago', dangerOffset: 0, density: 'Alta' },
  'NE-SW': { name: 'Suburbios Este', dangerOffset: 1, density: 'Alta' },
  'NE-SE': { name: 'Aserradero Viejo', dangerOffset: 1, density: 'Extrema' },

  'SW-NW': { name: 'Parque Comercial', dangerOffset: 0, density: 'Alta' },
  'SW-NE': { name: 'Estación Central', dangerOffset: 1, density: 'Alta' },
  'SW-SW': { name: 'Fundición Sur', dangerOffset: 1, density: 'Extrema' },
  'SW-SE': { name: 'Torres del Puerto', dangerOffset: 1, density: 'Extrema' },

  'SE-NW': { name: 'Hospital Santa Clara', dangerOffset: 0, density: 'Alta' },
  'SE-NE': { name: 'Cuartel Alfa', dangerOffset: 0, density: 'Extrema' },
  'SE-SW': { name: 'Depósito Blindado', dangerOffset: 1, density: 'Extrema' },
  'SE-SE': { name: 'Zona Cero Bastión', dangerOffset: 1, density: 'Extrema' },
};

export function createInitialMicroZones(): MicroZoneState[] {
  const zones: MicroZoneState[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const macroId = row < 2 ? (col < 2 ? 'NW' : 'NE') : col < 2 ? 'SW' : 'SE';
      const subRow = row % 2 === 0 ? 'N' : 'S';
      const subCol = col % 2 === 0 ? 'W' : 'E';
      const id = `${macroId}-${subRow}${subCol}`;
      const meta = MICRO_NAMES[id];
      const macro = MACRO_REGIONS[macroId];
      const dangerLevel = Math.min(4, macro.dangerBase + meta.dangerOffset);
      const x = col * MICRO_ZONE_SIZE;
      const y = row * MICRO_ZONE_SIZE;
      const targetKills = 6 + dangerLevel * 4;
      zones.push({
        id,
        col,
        row,
        macroId,
        name: meta.name,
        dangerLevel,
        resourceDensity: meta.density,
        x,
        y,
        width: MICRO_ZONE_SIZE,
        height: MICRO_ZONE_SIZE,
        zombiesKilled: 0,
        targetKills,
        cleared: false,
        discovered: false,
        blacksmithDiscovered: false,
        blueprintClaimed: false,
        smithyX: x + 3120,
        smithyY: y + 1350,
      });
    }
  }
  return zones;
}

export function getZoneAt(zones: MicroZoneState[], x: number, y: number): MicroZoneState {
  const col = Math.max(0, Math.min(3, Math.floor(x / MICRO_ZONE_SIZE)));
  const row = Math.max(0, Math.min(3, Math.floor(y / MICRO_ZONE_SIZE)));
  return zones[row * 4 + col];
}

function pickFrom<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

/**
 * Zombie loot roll using the 125-item database & scarce drop gates:
 * - Basic Zombie: 15% total chance to drop something (85% empty). If it hits, rolls basic table.
 * - Worker Zombie: 25% total chance to drop something (75% empty). If it hits, rolls profession loot.
 * - Mutant Zombie: NEVER drops anything (0%).
 */
export function rollZombieLoot(
  kind: ZombieKind,
  profession?: WorkerProfession,
  rng: () => number = Math.random
): Array<{ itemId: ItemId; count: number }> {
  if (kind === 'mutant') {
    return [];
  }

  const drops: Array<{ itemId: ItemId; count: number }> = [];

  if (kind === 'basic') {
    if (rng() >= 0.15) return [];
    if (rng() < 0.90) drops.push({ itemId: 'wallet', count: 1 });
    if (rng() < 0.70) drops.push({ itemId: 'phone', count: 1 });
    if (rng() < 0.40) drops.push({ itemId: 'coins', count: 1 + Math.floor(rng() * 3) });
    if (rng() < 0.25) drops.push({ itemId: 'pocket_knife', count: 1 });
    if (rng() < 0.10) drops.push({ itemId: 'swiss_knife', count: 1 });
    if (rng() < 0.18) drops.push({ itemId: pickFrom(['matches', 'batteries', 'cloth_scraps'] as ItemId[], rng), count: 1 });
    if (drops.length === 0) drops.push({ itemId: 'wallet', count: 1 });
    return drops;
  }

  // Worker zombie: 25% total drop probability (75% empty)
  if (rng() >= 0.25) return [];

  switch (profession) {
    case 'police':
      drops.push({ itemId: 'ammo', count: 2 + Math.floor(rng() * 4) });
      if (rng() < 0.35) drops.push({ itemId: 'pistol', count: 1 });
      if (rng() < 0.22) drops.push({ itemId: 'water_bottle', count: 1 });
      if (rng() < 0.30) drops.push({ itemId: 'flashlight', count: 1 });
      if (rng() < 0.25) drops.push({ itemId: 'whistle', count: 1 });
      break;
    case 'military':
      drops.push({ itemId: 'ammo', count: 3 + Math.floor(rng() * 5) });
      if (rng() < 0.45) drops.push({ itemId: 'pistol', count: 1 });
      if (rng() < 0.20) drops.push({ itemId: 'rifle', count: 1 });
      if (rng() < 0.30) drops.push({ itemId: 'rifle_ammo', count: 4 });
      if (rng() < 0.28) drops.push({ itemId: 'mre_ration', count: 1 });
      if (rng() < 0.30) drops.push({ itemId: 'batteries', count: 1 });
      break;
    case 'firefighter':
      drops.push({ itemId: 'rope', count: 1 + Math.floor(rng() * 2) });
      if (rng() < 0.55) drops.push({ itemId: 'axe', count: 1 });
      if (rng() < 0.22) drops.push({ itemId: 'water_bottle', count: 1 });
      if (rng() < 0.30) drops.push({ itemId: 'crowbar', count: 1 });
      break;
    case 'mason':
      drops.push({ itemId: 'rope', count: 1 });
      if (rng() < 0.65) drops.push({ itemId: 'scrap', count: 1 + Math.floor(rng() * 2) });
      if (rng() < 0.40) drops.push({ itemId: 'axe', count: 1 });
      if (rng() < 0.35) drops.push({ itemId: pickFrom(['hammer', 'pickaxe', 'shovel', 'spirit_level', 'tape_measure'], rng), count: 1 });
      if (rng() < 0.45) drops.push({ itemId: pickFrom(['nails', 'screws', 'bricks', 'cement_bag'], rng), count: 2 });
      break;
    case 'chef':
      drops.push({ itemId: pickFrom(['canned_beans', 'canned_soup', 'cooked_meat', 'cheese_block', 'bread_loaf'], rng), count: 1 });
      if (rng() < 0.25) drops.push({ itemId: 'water_bottle', count: 1 });
      if (rng() < 0.30) drops.push({ itemId: 'pocket_knife', count: 1 });
      if (rng() < 0.25) drops.push({ itemId: 'lighter', count: 1 });
      break;
    case 'medic':
      drops.push({ itemId: 'bandage', count: 1 });
      if (rng() < 0.45) drops.push({ itemId: 'medkit', count: 1 });
      if (rng() < 0.28) drops.push({ itemId: 'purified_water', count: 1 });
      if (rng() < 0.35) drops.push({ itemId: 'ethyl_alcohol', count: 1 });
      if (rng() < 0.25) drops.push({ itemId: pickFrom(['electrolytes', 'canned_peaches', 'protein_shake'], rng), count: 1 });
      break;
    default:
      drops.push({ itemId: 'rope', count: 1 });
      break;
  }

  return drops;
}

const HOUSE_TOOLS: ItemId[] = [
  'flashlight', 'pocket_knife', 'swiss_knife', 'scissors', 'utility_knife',
  'flat_screwdriver', 'phillips_screwdriver', 'lighter', 'matches', 'tape_measure', 'whistle',
];
const HOUSE_JUNK: ItemId[] = ['scrap', 'cloth_scraps', 'broken_glass', 'nails', 'matches'];
const KITCHEN_FOODS: ItemId[] = [
  'canned_beans', 'canned_tuna', 'canned_soup', 'canned_peaches', 'canned_meat', 'canned_peas', 'canned_corn',
  'dry_pasta', 'white_rice', 'cereal_bar', 'crackers', 'sweet_cookies', 'chocolate_bar', 'raw_meat', 'cooked_meat',
  'apple', 'banana', 'orange', 'bread_loaf', 'jam_jar', 'peanut_butter', 'potato_chips', 'nuts_mix', 'cheese_block', 'mre_ration',
];
const KITCHEN_DRINKS: ItemId[] = [
  'water_bottle', 'water_jug', 'canteen', 'dirty_water', 'purified_water', 'cola_soda', 'lemon_soda',
  'orange_juice', 'apple_juice', 'sports_drink', 'energy_drink', 'uht_milk', 'powdered_milk',
  'instant_coffee', 'tea_bags', 'broth_cubes', 'tonic_water', 'sparkling_water', 'protein_shake',
  'drinkable_yogurt', 'lemonade', 'electrolytes', 'iced_tea', 'canned_beer', 'wine_bottle',
];
const MEDICAL_ITEMS: ItemId[] = [
  'medkit', 'bandage', 'ethyl_alcohol', 'purified_water', 'electrolytes', 'needle_thread', 'scissors', 'carbon_filter',
];
const POLICE_ITEMS: ItemId[] = [
  'pistol', 'rifle', 'ammo', 'rifle_ammo', 'flashlight', 'batteries', 'whistle', 'crowbar', 'padlock', 'duct_tape',
];
const SMITHY_ITEMS: ItemId[] = [
  'sledgehammer', 'scrap', 'steel_plates', 'sheet_metal', 'reinforced_beams', 'nails', 'screws', 'nuts_washers', 'metal_hinges',
  'iron_pipes', 'barbed_wire', 'wire_mesh', 'welder', 'hacksaw', 'hammer', 'axe', 'pickaxe', 'charcoal',
];
const HARDWARE_ITEMS: ItemId[] = [
  'sledgehammer', 'axe', 'hammer', 'wrench', 'crowbar', 'pliers', 'hand_saw', 'hacksaw', 'shovel', 'pickaxe',
  'lug_wrench', 'adjustable_wrench', 'tape_measure', 'spirit_level', 'welder', 'multimeter',
  'wood_logs', 'wood_planks', 'bricks', 'cement_bag', 'sand', 'gravel_stone', 'pvc_pipes', 'acrylic_glass',
  'electrical_tape', 'waterproof_tarp', 'paint_varnish', 'padlock', 'drywall', 'industrial_glue',
];
const ELECTRONICS_ITEMS: ItemId[] = [
  'electronics', 'copper_wire', 'batteries', 'car_battery', 'metal_springs', 'gears', 'multimeter',
  'flat_screwdriver', 'phillips_screwdriver', 'pliers', 'electrical_tape', 'flashlight', 'phone',
];

export function rollLootPool(
  pool: LootPoolType,
  hasBackpack: boolean,
  rng: () => number = Math.random
): Array<{ itemId: ItemId; count: number }> {
  const out: Array<{ itemId: ItemId; count: number }> = [];
  const gate = rng();

  switch (pool) {
    case 'house': {
      if (!hasBackpack && gate < 0.14) {
        out.push({ itemId: 'backpack', count: 1 });
        break;
      }
      if (gate < 0.56) return []; // Most drawers/closets are empty
      if (gate < 0.80) {
        out.push({ itemId: pickFrom(HOUSE_JUNK, rng), count: 1 });
      } else if (gate < 0.93) {
        out.push({ itemId: pickFrom([...HOUSE_TOOLS, 'batteries', 'rope'] as ItemId[], rng), count: 1 });
      } else if (gate < 0.97) {
        out.push({ itemId: pickFrom(['cereal_bar', 'crackers', 'canned_beans', 'apple'] as ItemId[], rng), count: 1 });
      } else {
        out.push({ itemId: pickFrom(['water_bottle', 'dirty_water', 'cola_soda'] as ItemId[], rng), count: 1 });
      }
      break;
    }
    case 'kitchen':
    case 'food': {
      // Food & water are genuinely scarce even inside kitchens and supermarkets
      if (gate < 0.58) return [];
      if (gate < 0.82) {
        out.push({ itemId: pickFrom(['scrap', 'recycled_plastic', 'broken_glass', 'matches'] as ItemId[], rng), count: 1 });
      } else if (gate < 0.92) {
        out.push({ itemId: pickFrom(KITCHEN_FOODS, rng), count: 1 });
      } else {
        out.push({ itemId: pickFrom(KITCHEN_DRINKS, rng), count: 1 });
      }
      break;
    }
    case 'medical': {
      if (gate < 0.54) return [];
      if (gate < 0.78) {
        out.push({ itemId: pickFrom(['cloth_scraps', 'broken_glass', 'scrap'] as ItemId[], rng), count: 1 });
      } else {
        out.push({ itemId: pickFrom(MEDICAL_ITEMS, rng), count: 1 });
      }
      break;
    }
    case 'police': {
      if (!hasBackpack && gate < 0.16) {
        out.push({ itemId: 'backpack', count: 1 });
        break;
      }
      if (gate < 0.52) return [];
      if (gate < 0.76) {
        out.push({ itemId: pickFrom(['empty_casings', 'scrap', 'duct_tape'] as ItemId[], rng), count: 1 });
      } else {
        const picked = pickFrom(POLICE_ITEMS, rng);
        out.push({
          itemId: picked,
          count: picked === 'ammo' ? 3 + Math.floor(rng() * 4) : picked === 'rifle_ammo' ? 3 + Math.floor(rng() * 3) : 1,
        });
      }
      break;
    }
    case 'smithy': {
      if (gate < 0.48) return [];
      if (gate < 0.78) {
        out.push({ itemId: pickFrom(['scrap', 'charcoal', 'nails'] as ItemId[], rng), count: 1 });
      } else {
        out.push({ itemId: pickFrom(SMITHY_ITEMS, rng), count: 1 + (rng() < 0.35 ? 1 : 0) });
      }
      break;
    }
    case 'hardware': {
      if (gate < 0.52) return [];
      if (gate < 0.80) {
        out.push({ itemId: pickFrom(['nails', 'screws', 'scrap', 'wood_planks'] as ItemId[], rng), count: 1 + (rng() < 0.4 ? 1 : 0) });
      } else {
        const pickTool = pickFrom(HARDWARE_ITEMS, rng);
        out.push({ itemId: pickTool, count: 1 });
      }
      break;
    }
    case 'electronics': {
      if (gate < 0.54) return [];
      if (gate < 0.80) {
        out.push({ itemId: pickFrom(['copper_wire', 'broken_glass', 'scrap'] as ItemId[], rng), count: 1 });
      } else {
        out.push({ itemId: pickFrom(ELECTRONICS_ITEMS, rng), count: 1 });
      }
      break;
    }
    default:
      break;
  }

  return out;
}

export function createEmptyPlayer(spawnX: number, spawnY: number): PlayerState {
  return {
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    radius: 17,
    angle: 0,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    thirst: 100,
    stress: 0,
    bleeding: false,
    sick: false,
    flashlightBattery: 0, // Must find Flashlight + AA/AAA Batteries in the world
    flashlightOn: false,
    lighterLitTimer: 0,
    toolModeIdx: 0,
    crossbowCharge: 0,
    zoomActive: false,
    hasBackpack: false,
    selectedHotbar: 0,
    hotbar: Array(HOTBAR_SIZE).fill(null),
    backpack: Array(BACKPACK_SIZE).fill(null),
    walkPhase: 0,
    attackTimer: 0,
    attackDuration: 0.28,
    attackHitApplied: false,
    hitFlash: 0,
    stepDist: 0,
    expression: 'normal',
    z: 0,
    vz: 0,
    onGround: true,
    peakFallSpeed: 0,
    isCrouching: false,
    crouchT: 0,
    colliderHeight: 1.7,
    isSprinting: false,
    stamina: 100,
    maxStamina: 100,
    exhausted: false,
    exhaustTimer: 0,
  };
}

export function countItem(player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>, itemId: ItemId): number {
  let total = 0;
  for (const s of player.hotbar) {
    if (s && s.itemId === itemId) total += s.count;
  }
  if (player.hasBackpack) {
    for (const s of player.backpack) {
      if (s && s.itemId === itemId) total += s.count;
    }
  }
  return total;
}

export function getDefaultMaxDurability(itemId: ItemId): number {
  const def = ITEM_DEFS[itemId];
  if (def.maxDurability && def.maxDurability > 0) return def.maxDurability;
  if (itemId === 'reinforced_axe') return 140;
  if (itemId === 'spiked_bat') return 110;
  if (itemId === 'sledgehammer') return 100;
  if (itemId === 'rifle') return 120;
  if (itemId === 'pistol') return 100;
  if (itemId === 'crossbow') return 95;
  if (itemId === 'axe' || itemId === 'pickaxe' || itemId === 'crowbar' || itemId === 'welder') return 90;
  if (itemId === 'hammer' || itemId === 'wrench' || itemId === 'shovel') return 85;
  if (itemId === 'swiss_knife' || itemId === 'pocket_knife' || itemId === 'hand_saw' || itemId === 'hacksaw') return 75;
  if (def.category === 'tool') return 65;
  if (def.category === 'weapon') return 85;
  return 0;
}

export function ensureSlotDurability(slot: InventorySlot): void {
  const maxD = getDefaultMaxDurability(slot.itemId);
  if (maxD <= 0) return;
  if (slot.maxDurability === undefined || slot.maxDurability <= 0) slot.maxDurability = maxD;
  if (slot.durability === undefined) slot.durability = slot.maxDurability;
}

export function damageSlotDurability(slot: InventorySlot, amount = 1): { broken: boolean; remaining: number } {
  ensureSlotDurability(slot);
  if (!slot.maxDurability) return { broken: false, remaining: 100 };
  slot.durability = Math.max(0, (slot.durability ?? slot.maxDurability) - amount);
  return { broken: slot.durability <= 0, remaining: slot.durability };
}

export function getRepairCost(itemId: ItemId): Array<{ itemId: ItemId; count: number }> {
  const def = ITEM_DEFS[itemId];
  if (def.category === 'weapon' || itemId === 'welder' || itemId === 'reinforced_axe') {
    return [
      { itemId: 'scrap', count: 2 },
      { itemId: 'motor_oil', count: 1 },
    ];
  }
  return [
    { itemId: 'scrap', count: 1 },
    { itemId: 'duct_tape', count: 1 },
  ];
}

export function canRepairSlot(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  slot: InventorySlot
): boolean {
  ensureSlotDurability(slot);
  if (!slot.maxDurability || (slot.durability ?? slot.maxDurability) >= slot.maxDurability) return false;
  return getRepairCost(slot.itemId).every((c) => countItem(player, c.itemId) >= c.count);
}

export function repairSlot(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  slot: InventorySlot
): boolean {
  if (!canRepairSlot(player, slot)) return false;
  for (const c of getRepairCost(slot.itemId)) {
    consumeItem(player, c.itemId, c.count);
  }
  slot.durability = slot.maxDurability;
  return true;
}

export function addItemToInventory(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  itemId: ItemId,
  count: number
): { added: number; equippedBackpack: boolean } {
  if (itemId === 'backpack' && !player.hasBackpack) {
    player.hasBackpack = true;
    return { added: 1, equippedBackpack: true };
  }

  const def = ITEM_DEFS[itemId];
  const maxDur = getDefaultMaxDurability(itemId);
  let remaining = count;

  const tryFill = (slots: Array<InventorySlot | null>) => {
    for (let i = 0; i < slots.length && remaining > 0; i++) {
      const slot = slots[i];
      if (slot && slot.itemId === itemId && slot.count < def.maxStack) {
        const space = def.maxStack - slot.count;
        const move = Math.min(space, remaining);
        slot.count += move;
        remaining -= move;
      }
    }
    for (let i = 0; i < slots.length && remaining > 0; i++) {
      if (!slots[i]) {
        const move = Math.min(def.maxStack, remaining);
        slots[i] = maxDur > 0 ? { itemId, count: move, durability: maxDur, maxDurability: maxDur } : { itemId, count: move };
        remaining -= move;
      }
    }
  };

  tryFill(player.hotbar);
  if (remaining > 0 && player.hasBackpack) {
    tryFill(player.backpack);
  }

  return { added: count - remaining, equippedBackpack: false };
}

export function consumeItem(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  itemId: ItemId,
  count: number
): boolean {
  if (countItem(player, itemId) < count) return false;
  let remaining = count;

  const drain = (slots: Array<InventorySlot | null>) => {
    for (let i = slots.length - 1; i >= 0 && remaining > 0; i--) {
      const slot = slots[i];
      if (slot && slot.itemId === itemId) {
        const take = Math.min(slot.count, remaining);
        slot.count -= take;
        remaining -= take;
        if (slot.count <= 0) {
          slots[i] = null;
        }
      }
    }
  };

  if (player.hasBackpack) drain(player.backpack);
  drain(player.hotbar);
  return true;
}

export interface ConsumeResult {
  ok: boolean;
  msg: string;
  color: string;
  needOpener?: boolean;
  becameSick?: boolean;
}

export function consumePlayerItem(
  player: PlayerState,
  itemId: ItemId,
  rng: () => number = Math.random
): ConsumeResult {
  const def = ITEM_DEFS[itemId];

  // Batteries recharge flashlight battery
  if (itemId === 'batteries') {
    if (countItem(player, 'flashlight') <= 0 && player.flashlightBattery >= 100) {
      return { ok: false, msg: 'Batería de linterna ya está al 100%.', color: '#F59E0B' };
    }
    if (!consumeItem(player, 'batteries', 1)) {
      return { ok: false, msg: 'Sin pilas AA/AAA.', color: '#EF4444' };
    }
    player.flashlightBattery = Math.min(100, player.flashlightBattery + 50);
    return {
      ok: true,
      msg: `Pila cargada (${Math.round(player.flashlightBattery)}% linterna)`,
      color: '#FDE047',
    };
  }

  // Cloth scraps & needle_thread can patch bleeding directly
  if (itemId === 'cloth_scraps' || itemId === 'needle_thread') {
    if (!player.bleeding) {
      return { ok: false, msg: 'No estás sangrando ahora mismo.', color: '#94A3B8' };
    }
    consumeItem(player, itemId, 1);
    player.bleeding = false;
    player.hp = Math.min(player.maxHp, player.hp + (itemId === 'needle_thread' ? 14 : 6));
    return { ok: true, msg: 'Hemorragia detenida', color: '#4ADE80' };
  }

  // Ethyl alcohol cures sickness directly
  if (itemId === 'ethyl_alcohol') {
    if (!player.sick && player.hp >= player.maxHp) {
      return { ok: false, msg: 'No estás enfermo ni herido.', color: '#94A3B8' };
    }
    consumeItem(player, itemId, 1);
    player.sick = false;
    player.hp = Math.min(player.maxHp, player.hp + 10);
    return { ok: true, msg: 'Desinfectado: Enfermedad curada', color: '#38BDF8' };
  }

  const isConsumableCat = def.category === 'food' || def.category === 'drink' || def.category === 'medical';
  if (!isConsumableCat) {
    return { ok: false, msg: 'Este objeto no se puede consumir directamente.', color: '#94A3B8' };
  }

  // Canned food requires Pocket Knife or Swiss Knife!
  if (def.requiresCanOpener) {
    const hasOpener = countItem(player, 'pocket_knife') > 0 || countItem(player, 'swiss_knife') > 0;
    if (!hasOpener) {
      return {
        ok: false,
        msg: 'Lata cerrada: necesitas Navaja común o Navaja suiza para abrirla.',
        color: '#F59E0B',
        needOpener: true,
      };
    }
  }

  if (!consumeItem(player, itemId, 1)) {
    return { ok: false, msg: 'Objeto no disponible.', color: '#EF4444' };
  }

  if (def.healHp) player.hp = Math.min(player.maxHp, player.hp + def.healHp);
  if (def.restoreHunger) player.hunger = Math.min(100, player.hunger + def.restoreHunger);
  if (def.restoreThirst) player.thirst = Math.min(100, player.thirst + def.restoreThirst);
  if (def.reduceStress) player.stress = Math.max(0, player.stress - def.reduceStress);
  if (def.stopBleeding) player.bleeding = false;
  if (def.cureSick) player.sick = false;

  let becameSick = false;
  if (def.riskRaw && rng() < 0.45) {
    player.sick = true;
    becameSick = true;
  }

  return {
    ok: true,
    msg: becameSick ? `${def.name} (¡Intoxicación! Toma Alcohol/Botiquín)` : `+${def.name}`,
    color: becameSick ? '#A3E635' : '#4ADE80',
    becameSick,
  };
}

export function canCraftRecipe(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  recipe: RecipeDef,
  unlockedRecipes: Set<string>,
  nearFire = false
): boolean {
  if (recipe.requiresBlueprint && !unlockedRecipes.has(recipe.id)) {
    return false;
  }
  if (recipe.requiresFire && !nearFire) {
    return false;
  }
  return recipe.ingredients.every((ing) => countItem(player, ing.itemId) >= ing.count);
}

export function craftRecipe(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  recipe: RecipeDef,
  unlockedRecipes: Set<string>,
  nearFire = false
): boolean {
  if (!canCraftRecipe(player, recipe, unlockedRecipes, nearFire)) return false;

  for (const ing of recipe.ingredients) {
    consumeItem(player, ing.itemId, ing.count);
  }
  const res = addItemToInventory(player, recipe.resultId, recipe.resultCount);
  if (res.added < recipe.resultCount && !res.equippedBackpack) {
    for (const ing of recipe.ingredients) {
      addItemToInventory(player, ing.itemId, ing.count);
    }
    return false;
  }
  return true;
}

export function canExecuteTrade(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  offer: TradeOffer,
  clearedZonesCount: number
): boolean {
  if (clearedZonesCount < offer.minClearedZones) return false;
  return offer.give.every((g) => countItem(player, g.itemId) >= g.count);
}

export function executeTrade(
  player: Pick<PlayerState, 'hotbar' | 'backpack' | 'hasBackpack'>,
  offer: TradeOffer,
  clearedZonesCount: number
): boolean {
  if (!canExecuteTrade(player, offer, clearedZonesCount)) return false;
  for (const g of offer.give) {
    consumeItem(player, g.itemId, g.count);
  }
  for (const r of offer.receive) {
    addItemToInventory(player, r.itemId, r.count);
  }
  return true;
}

export function stepSurvivalNeeds(
  player: Pick<PlayerState, 'hp' | 'maxHp' | 'hunger' | 'thirst' | 'stress' | 'bleeding' | 'sick'>,
  dt: number,
  isMoving: boolean
): void {
  // Realistic gradual human decay over multiple minutes / game days
  const moveMult = isMoving ? 1.3 : 1.0;
  player.hunger = Math.max(0, player.hunger - 0.055 * moveMult * dt);
  player.thirst = Math.max(0, player.thirst - (0.085 + (player.sick ? 0.06 : 0)) * moveMult * dt);

  let hpDrain = 0;
  if (player.hunger <= 0) hpDrain += 0.35;
  if (player.thirst <= 0) hpDrain += 0.55;
  if (player.bleeding) hpDrain += 1.2;
  if (player.sick) hpDrain += 0.65;

  if (hpDrain > 0) {
    player.hp = Math.max(0, player.hp - hpDrain * dt);
  }
  player.stress = Math.max(0, Math.min(100, player.stress));
}

export function parseSaveData(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SaveData;
    if (!parsed || parsed.version !== 1 || !parsed.player || !Array.isArray(parsed.zones)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function revealFogAround(
  fogGrid: Uint8Array,
  zones: MicroZoneState[],
  px: number,
  py: number,
  radius = 680
): boolean {
  let changed = false;
  const minCol = Math.max(0, Math.floor((px - radius) / FOG_CELL_SIZE));
  const maxCol = Math.min(FOG_GRID_SIZE - 1, Math.floor((px + radius) / FOG_CELL_SIZE));
  const minRow = Math.max(0, Math.floor((py - radius) / FOG_CELL_SIZE));
  const maxRow = Math.min(FOG_GRID_SIZE - 1, Math.floor((py + radius) / FOG_CELL_SIZE));

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const cx = (c + 0.5) * FOG_CELL_SIZE;
      const cy = (r + 0.5) * FOG_CELL_SIZE;
      if (Math.hypot(cx - px, cy - py) <= radius + FOG_CELL_SIZE * 0.5) {
        const idx = r * FOG_GRID_SIZE + c;
        if (fogGrid[idx] === 0) {
          fogGrid[idx] = 1;
          changed = true;
        }
      }
    }
  }

  const currentZone = getZoneAt(zones, px, py);
  if (!currentZone.discovered) {
    currentZone.discovered = true;
    changed = true;
  }
  return changed;
}

export function isInsideBuilding(x: number, y: number, b: Pick<Building, 'x' | 'y' | 'w' | 'h'>): boolean {
  return x > b.x + 12 && x < b.x + b.w - 12 && y > b.y + 12 && y < b.y + b.h - 12;
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  // Slab / Liang-Barsky exact ray-AABB intersection (never misses thin 14px walls!)
  const dx = x2 - x1;
  const dy = y2 - y1;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < rx || x1 > rx + rw) return false;
  } else {
    const invD = 1 / dx;
    let t1 = (rx - x1) * invD;
    let t2 = (rx + rw - x1) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < ry || y1 > ry + rh) return false;
  } else {
    const invD = 1 / dy;
    let t1 = (ry - y1) * invD;
    let t2 = (ry + rh - y1) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMax >= 0 && tMin <= 1;
}

export function hasInteriorLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  b: Pick<Building, 'walls' | 'doors'>
): boolean {
  for (const w of b.walls) {
    if (segmentIntersectsRect(x1, y1, x2, y2, w.x, w.y, w.w, w.h)) {
      return false;
    }
  }
  for (const d of b.doors) {
    if (!d.open && !d.broken && segmentIntersectsRect(x1, y1, x2, y2, d.x, d.y, d.w, d.h)) {
      return false;
    }
  }
  return true;
}

export function hasBuildingLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  buildings: Array<Pick<Building, 'x' | 'y' | 'w' | 'h' | 'walls' | 'doors'>>
): boolean {
  const minX = Math.min(x1, x2) - 12;
  const maxX = Math.max(x1, x2) + 12;
  const minY = Math.min(y1, y2) - 12;
  const maxY = Math.max(y1, y2) + 12;
  for (const b of buildings) {
    if (b.x + b.w < minX || b.x > maxX || b.y + b.h < minY || b.y > maxY) continue;
    if (!hasInteriorLineOfSight(x1, y1, x2, y2, b)) return false;
  }
  return true;
}

export function computeZombieVisionRange(
  isNight: boolean,
  hasFlashlightOn: boolean,
  hasFlame: boolean,
  kind: ZombieKind
): number {
  const kindMult = kind === 'mutant' ? 1.18 : 1.0;
  if (isNight) {
    if (hasFlashlightOn) return Math.round(390 * kindMult);
    if (hasFlame) return Math.round(205 * kindMult);
    return Math.round(115 * kindMult);
  }
  if (hasFlashlightOn) return Math.round(330 * kindMult);
  return Math.round(270 * kindMult);
}

export function canZombieSeePlayer(
  z: Pick<Zombie, 'x' | 'y' | 'kind'>,
  player: Pick<PlayerState, 'x' | 'y'>,
  isNight: boolean,
  hasFlashlightOn: boolean,
  hasFlame: boolean,
  buildings: Array<Pick<Building, 'x' | 'y' | 'w' | 'h' | 'walls' | 'doors'>>
): boolean {
  const range = computeZombieVisionRange(isNight, hasFlashlightOn, hasFlame, z.kind);
  const dist = Math.hypot(player.x - z.x, player.y - z.y);
  if (dist > range) return false;
  return hasBuildingLineOfSight(z.x, z.y, player.x, player.y, buildings);
}

export const NOISE_PRIORITIES: Record<NoiseType, number> = {
  alarm: 4,
  phone: 3,
  explosion: 3,
  demolition: 3,
  rifle: 2,
  gun: 2,
  door_break: 2,
  whistle: 2,
  run: 1,
  door_bash: 1,
  tool: 1,
  glass: 1,
  stealth: 0,
};

export function applyNoiseToZombie(
  z: Pick<Zombie, 'x' | 'y' | 'state' | 'attractX' | 'attractY' | 'attractTimer' | 'noisePriority'>,
  nx: number,
  ny: number,
  radius: number,
  type: NoiseType = 'tool'
): boolean {
  if (z.state === 'ko' || radius <= 0) return false;
  if (Math.hypot(z.x - nx, z.y - ny) > radius) return false;

  const incomingPriority = NOISE_PRIORITIES[type] ?? 1;
  const currentPriority = z.attractTimer > 0 ? (z.noisePriority ?? 0) : 0;

  // Only phone/alarm distract a zombie actively chasing the player, and higher-priority active alarms stay locked
  const isHighDistraction = type === 'phone' || type === 'alarm';
  if (z.state === 'chase' && !isHighDistraction) {
    return false;
  }
  if (z.attractTimer > 0 && incomingPriority < currentPriority) {
    return false;
  }

  z.attractX = nx;
  z.attractY = ny;
  z.attractTimer = type === 'alarm' ? 9.5 : type === 'phone' ? 7.5 : type === 'rifle' || type === 'gun' ? 6.0 : 4.5;
  z.noisePriority = incomingPriority;

  if (z.state === 'patrol' || z.state === 'investigating' || ((type === 'phone' || type === 'alarm') && z.state !== 'windup')) {
    z.state = 'alert';
  }
  return true;
}

export function getDoorMaxHp(door: Pick<DoorObj, 'locked' | 'welded' | 'hp' | 'maxHp'>): number {
  if (door.maxHp && door.maxHp > 0) return door.maxHp;
  if (door.welded) return 180;
  if (door.locked) return 120;
  return door.hp && door.hp > 0 ? door.hp : 80;
}

/**
 * Balanced door bashing damage per hit (called every ~0.85s per zombie):
 * Standard wood door (80 HP): 1 basic/worker zombie = ~8.5 dmg per 0.85s (~10 dps -> 8s solo, 4s duo, 2.7s trio).
 */
export function getDoorBashDamage(door: Pick<DoorObj, 'locked' | 'welded'>, zKind: ZombieKind): number {
  const base = zKind === 'mutant' ? 20 : zKind === 'worker' ? 9.5 : 8.5;
  if (door.welded) return base * 0.45;
  if (door.locked) return base * 0.72;
  return base;
}

/**
 * Checks whether a point (x, y) falls inside any building footprint expanded by `margin` pixels.
 * Use this for ALL exterior spawning (trees, bushes, flora, vehicles, crates, campsites, zombies, obstacles).
 */
export function isInsideAnyBuilding(
  x: number,
  y: number,
  buildings: Array<Pick<Building, 'x' | 'y' | 'w' | 'h'>>,
  margin = 48
): boolean {
  for (const b of buildings) {
    if (x > b.x - margin && x < b.x + b.w + margin && y > b.y - margin && y < b.y + b.h + margin) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a point (x, y) is too close to any building doorway (exterior or interior),
 * keeping door entrances completely clear so players and NPCs never get blocked.
 */
export function isBlockingAnyDoor(
  x: number,
  y: number,
  buildings: Array<Pick<Building, 'x' | 'y' | 'w' | 'h' | 'doors'>>,
  clearance = 68
): boolean {
  for (const b of buildings) {
    for (const d of b.doors) {
      const cx = d.x + d.w * 0.5;
      const cy = d.y + d.h * 0.5;
      if (Math.hypot(x - cx, y - cy) < clearance) {
        return true;
      }
      if (d.outsideX !== undefined && d.outsideY !== undefined) {
        if (Math.hypot(x - d.outsideX, y - d.outsideY) < clearance * 0.72) {
          return true;
        }
      }
    }
  }
  return false;
}

export interface SpawnMaskContext {
  roads: Array<{ x: number; y: number; w: number; h: number }>;
  plazas: Array<{ x: number; y: number; w: number; h: number }>;
  buildings: Array<Pick<Building, 'x' | 'y' | 'w' | 'h' | 'doors'>>;
  waterBodies: WaterBody[];
  bridges: Bridge[];
}

export type SpawnLayerType = 'vegetation' | 'reeds' | 'vehicle' | 'campsite' | 'prop' | 'obstacle' | 'zombie';

/**
 * Checks whether (x, y) overlaps any road rect expanded by `margin` pixels.
 * Remember rendered sidewalks extend 16px outside the asphalt rect, so pass margin >= 16 + radius + extra.
 */
export function isOnRoad(
  x: number,
  y: number,
  roads: Array<{ x: number; y: number; w: number; h: number }>,
  margin = 0
): boolean {
  for (const r of roads) {
    if (x > r.x - margin && x < r.x + r.w + margin && y > r.y - margin && y < r.y + r.h + margin) {
      return true;
    }
  }
  return false;
}

export function isOnPlaza(
  x: number,
  y: number,
  plazas: Array<{ x: number; y: number; w: number; h: number }>,
  margin = 0
): boolean {
  for (const pl of plazas) {
    if (x > pl.x - margin && x < pl.x + pl.w + margin && y > pl.y - margin && y < pl.y + pl.h + margin) {
      return true;
    }
  }
  return false;
}

/**
 * Mandatory layer-mask check for world entity placement.
 * - 'vegetation': pure grass/soil/forest ONLY (never on road+sidewalk+25+radius, never inside buildings+45, never blocking doors, never in water/plaza).
 * - 'reeds': shallow river/lake edges only (never on road/sidewalk, plaza, or building).
 * - 'vehicle': strictly inside asphalt road body (never inside buildings+45 or blocking doors or in water).
 * - 'campsite': pure open land away from road+sidewalk, plaza, water, buildings+50, doors.
 * - 'prop' / 'obstacle': never on road+sidewalk, plaza, water, buildings+45, doors.
 * - 'zombie': never inside buildings+26 or deep water.
 */
export function canSpawnAt(
  x: number,
  y: number,
  radius: number,
  type: SpawnLayerType,
  ctx: SpawnMaskContext
): boolean {
  const ws = getWaterStateAt(x, y, ctx.waterBodies, ctx.bridges);

  if (type === 'reeds') {
    if (ws !== 'shallow') return false;
    if (isOnRoad(x, y, ctx.roads, 16 + radius + 12)) return false;
    if (isOnPlaza(x, y, ctx.plazas, radius + 12)) return false;
    if (isInsideAnyBuilding(x, y, ctx.buildings, 45)) return false;
    return true;
  }

  if (type === 'vegetation') {
    if (ws !== 'land') return false;
    if (isOnRoad(x, y, ctx.roads, 16 + radius + 25)) return false;
    if (isOnPlaza(x, y, ctx.plazas, radius + 18)) return false;
    if (isInsideAnyBuilding(x, y, ctx.buildings, Math.max(45, radius + 24))) return false;
    if (isBlockingAnyDoor(x, y, ctx.buildings, 68 + radius)) return false;
    return true;
  }

  if (type === 'vehicle') {
    if (ws !== 'land') return false;
    const insideRoadAsphalt = ctx.roads.some(
      (r) => x >= r.x + 12 && x <= r.x + r.w - 12 && y >= r.y + 12 && y <= r.y + r.h - 12
    );
    if (!insideRoadAsphalt) return false;
    if (isInsideAnyBuilding(x, y, ctx.buildings, 45)) return false;
    if (isBlockingAnyDoor(x, y, ctx.buildings, 75)) return false;
    return true;
  }

  if (type === 'campsite') {
    if (ws !== 'land') return false;
    if (isOnRoad(x, y, ctx.roads, 16 + radius + 16)) return false;
    if (isOnPlaza(x, y, ctx.plazas, radius + 18)) return false;
    if (isInsideAnyBuilding(x, y, ctx.buildings, Math.max(52, radius + 24))) return false;
    if (isBlockingAnyDoor(x, y, ctx.buildings, 76)) return false;
    return true;
  }

  if (type === 'zombie') {
    if (ws === 'deep') return false;
    if (isInsideAnyBuilding(x, y, ctx.buildings, Math.max(24, radius + 6))) return false;
    return true;
  }

  // 'prop' | 'obstacle'
  if (ws !== 'land') return false;
  if (isOnRoad(x, y, ctx.roads, 16 + radius + 10)) return false;
  if (isOnPlaza(x, y, ctx.plazas, radius + 10)) return false;
  if (isInsideAnyBuilding(x, y, ctx.buildings, Math.max(45, radius + 16))) return false;
  if (isBlockingAnyDoor(x, y, ctx.buildings, 68 + radius * 0.5)) return false;
  return true;
}

/**
 * Push-out circle-vs-AABB resolver along the minimum penetration axis (independent X/Y separation).
 * Guarantees an entity (player, NPC, zombie) can NEVER pass through or stay lodged inside any wall or closed door.
 */
function pushCircleOutOfRect(
  ent: { x: number; y: number; radius: number },
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const closestX = Math.max(rx, Math.min(ent.x, rx + rw));
  const closestY = Math.max(ry, Math.min(ent.y, ry + rh));
  const dx = ent.x - closestX;
  const dy = ent.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= ent.radius * ent.radius) return false;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = ent.radius - dist;
    ent.x += (dx / dist) * push;
    ent.y += (dy / dist) * push;
  } else {
    // Entity center is directly inside the rect — push out through the nearest face!
    const leftPen = ent.x - rx;
    const rightPen = rx + rw - ent.x;
    const topPen = ent.y - ry;
    const bottomPen = ry + rh - ent.y;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === leftPen) ent.x = rx - ent.radius;
    else if (minPen === rightPen) ent.x = rx + rw + ent.radius;
    else if (minPen === topPen) ent.y = ry - ent.radius;
    else ent.y = ry + rh + ent.radius;
  }
  return true;
}

/**
 * Solid AABB collision resolver for all building walls (exterior & interior) and closed/locked/welded doors.
 * Open or broken doors leave a clean walkable gap. Runs 2 relaxation passes for airtight corner handling.
 */
export function resolveEntityBuildingCollisions(
  ent: { x: number; y: number; radius: number },
  buildings: Array<Pick<Building, 'x' | 'y' | 'w' | 'h' | 'walls' | 'doors'>>
): boolean {
  let collided = false;
  for (let pass = 0; pass < 2; pass++) {
    let any = false;
    for (const b of buildings) {
      if (
        ent.x < b.x - ent.radius - 24 ||
        ent.x > b.x + b.w + ent.radius + 24 ||
        ent.y < b.y - ent.radius - 24 ||
        ent.y > b.y + b.h + ent.radius + 24
      ) {
        continue;
      }
      for (const w of b.walls) {
        if (pushCircleOutOfRect(ent, w.x, w.y, w.w, w.h)) {
          any = true;
          collided = true;
        }
      }
      for (const d of b.doors) {
        if (d.open || d.broken) continue;
        if (pushCircleOutOfRect(ent, d.x, d.y, d.w, d.h)) {
          any = true;
          collided = true;
        }
      }
    }
    if (!any) break;
  }
  return collided;
}

/**
 * Computes whether a door lies on the outer perimeter of a building and its safe exterior/interior waypoints.
 */
export function getDoorExitPoint(
  door: Pick<DoorObj, 'x' | 'y' | 'w' | 'h' | 'horizontal' | 'outsideX' | 'outsideY' | 'insideX' | 'insideY' | 'isExterior'>,
  b: Pick<Building, 'x' | 'y' | 'w' | 'h'>,
  outOffset = 54,
  inOffset = 38
): { isExterior: boolean; cx: number; cy: number; outsideX: number; outsideY: number; insideX: number; insideY: number } {
  const cx = door.x + door.w * 0.5;
  const cy = door.y + door.h * 0.5;

  if (
    door.outsideX !== undefined &&
    door.outsideY !== undefined &&
    door.insideX !== undefined &&
    door.insideY !== undefined &&
    door.isExterior !== undefined
  ) {
    return {
      isExterior: door.isExterior,
      cx,
      cy,
      outsideX: door.outsideX,
      outsideY: door.outsideY,
      insideX: door.insideX,
      insideY: door.insideY,
    };
  }

  const distSouth = Math.abs(cy - (b.y + b.h - 9));
  const distNorth = Math.abs(cy - (b.y + 9));
  const distWest = Math.abs(cx - (b.x + 9));
  const distEast = Math.abs(cx - (b.x + b.w - 9));
  const minDist = Math.min(distSouth, distNorth, distWest, distEast);
  const isExterior = minDist < 18;

  let nx = 0;
  let ny = 1;
  if (minDist === distSouth) {
    nx = 0;
    ny = 1;
  } else if (minDist === distNorth) {
    nx = 0;
    ny = -1;
  } else if (minDist === distWest) {
    nx = -1;
    ny = 0;
  } else {
    nx = 1;
    ny = 0;
  }

  return {
    isExterior,
    cx,
    cy,
    outsideX: cx + nx * outOffset,
    outsideY: cy + ny * outOffset,
    insideX: cx - nx * inOffset,
    insideY: cy - ny * inOffset,
  };
}

/**
 * Finds the best doorway to steer through when moving from (zx, zy) to (tx, ty)
 * and a building's wall separates them (either exiting a building toward outdoor target or entering).
 * When `alwaysExitWhenInside` is true (used for survivor NPCs), any indoor entity heading outside
 * MUST route cleanly through a doorway to its exterior waypoint even if the door is open or partial
 * line-of-sight grazes the doorframe.
 */
export function findDoorwayStep(
  zx: number,
  zy: number,
  tx: number,
  ty: number,
  buildings: Array<Pick<Building, 'x' | 'y' | 'w' | 'h' | 'walls' | 'doors'>>,
  alwaysExitWhenInside = false
): {
  door: DoorObj;
  cx: number;
  cy: number;
  outsideX: number;
  outsideY: number;
  insideX: number;
  insideY: number;
  isExterior: boolean;
  building: Pick<Building, 'x' | 'y' | 'w' | 'h' | 'walls' | 'doors'>;
} | null {
  const insideB = buildings.find((b) => isInsideBuilding(zx, zy, b));
  const targetB = buildings.find((b) => isInsideBuilding(tx, ty, b));
  const exiting = Boolean(insideB && targetB !== insideB);

  if (!(alwaysExitWhenInside && exiting) && hasBuildingLineOfSight(zx, zy, tx, ty, buildings)) {
    return null;
  }

  const candidates = insideB ? [insideB] : targetB ? [targetB] : buildings;

  let best: {
    door: DoorObj;
    cx: number;
    cy: number;
    outsideX: number;
    outsideY: number;
    insideX: number;
    insideY: number;
    isExterior: boolean;
    building: Pick<Building, 'x' | 'y' | 'w' | 'h' | 'walls' | 'doors'>;
  } | null = null;
  let bestScore = Infinity;

  for (const b of candidates) {
    if (b !== insideB && b !== targetB) {
      if (
        b.x + b.w < Math.min(zx, tx) - 100 ||
        b.x > Math.max(zx, tx) + 100 ||
        b.y + b.h < Math.min(zy, ty) - 100 ||
        b.y > Math.max(zy, ty) + 100
      ) {
        continue;
      }
    }
    for (const door of b.doors) {
      if (door.welded) continue;
      const wp = getDoorExitPoint(door, b);
      const dToZ = Math.hypot(wp.cx - zx, wp.cy - zy);
      const dToT = Math.hypot(tx - wp.outsideX, ty - wp.outsideY);

      // Strictly prefer doors with direct LOS from current room (ignoring the candidate door itself, since NPCs can open it!)
      const otherObstacles = {
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        walls: b.walls,
        doors: b.doors.filter((od) => od !== door),
      };
      const losFromZ = hasBuildingLineOfSight(zx, zy, wp.cx, wp.cy, [otherObstacles]);
      const exteriorBonus = exiting && wp.isExterior && losFromZ ? -360 : exiting && wp.isExterior ? -60 : 0;
      const wallBlockPenalty = exiting && !losFromZ ? 520 : 0;
      const lockedPenalty = door.locked ? 90 : 0;

      const score = dToZ + dToT * 0.45 + exteriorBonus + wallBlockPenalty + lockedPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = {
          door,
          cx: wp.cx,
          cy: wp.cy,
          outsideX: wp.outsideX,
          outsideY: wp.outsideY,
          insideX: wp.insideX,
          insideY: wp.insideY,
          isExterior: wp.isExterior,
          building: b,
        };
      }
    }
  }
  return best;
}

// =========================================================================
// WATER PHYSICS (Rivers, Lakes, Bridges, Fords, Shoreline Detection)
// =========================================================================
function distPointToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function getBridgeAt(x: number, y: number, bridges: Bridge[]): Bridge | null {
  for (const br of bridges) {
    if (x >= br.x && x <= br.x + br.w && y >= br.y && y <= br.y + br.h) return br;
  }
  return null;
}

export function getWaterStateAt(
  x: number,
  y: number,
  waterBodies: WaterBody[],
  bridges: Bridge[]
): 'land' | 'bridge' | 'ford' | 'shallow' | 'deep' {
  const br = getBridgeAt(x, y, bridges);
  if (br) return br.kind === 'ford' ? 'ford' : 'bridge';

  for (const wb of waterBodies) {
    if (wb.kind === 'lake' && wb.cx !== undefined && wb.cy !== undefined && wb.rx && wb.ry) {
      const cos = Math.cos(-(wb.angle ?? 0));
      const sin = Math.sin(-(wb.angle ?? 0));
      const dx = x - wb.cx;
      const dy = y - wb.cy;
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const norm = (lx * lx) / (wb.rx * wb.rx) + (ly * ly) / (wb.ry * wb.ry);
      if (norm <= 0.68) return 'deep';
      if (norm <= 1.0) return 'shallow';
    } else if (wb.kind === 'river' && wb.points && wb.width) {
      const half = wb.width * 0.5;
      for (let i = 0; i < wb.points.length - 1; i++) {
        const a = wb.points[i];
        const b = wb.points[i + 1];
        const d = distPointToSegment(x, y, a.x, a.y, b.x, b.y);
        if (d <= half * 0.66) return 'deep';
        if (d <= half) return 'shallow';
      }
    }
  }
  return 'land';
}

export function isNearWaterShore(
  x: number,
  y: number,
  waterBodies: WaterBody[],
  maxDist = 66
): boolean {
  for (const wb of waterBodies) {
    if (wb.kind === 'lake' && wb.cx !== undefined && wb.cy !== undefined && wb.rx && wb.ry) {
      const dx = x - wb.cx;
      const dy = y - wb.cy;
      const norm = Math.sqrt((dx * dx) / ((wb.rx + maxDist) ** 2) + (dy * dy) / ((wb.ry + maxDist) ** 2));
      if (norm <= 1.0) return true;
    } else if (wb.kind === 'river' && wb.points && wb.width) {
      const reach = wb.width * 0.5 + maxDist;
      for (let i = 0; i < wb.points.length - 1; i++) {
        if (distPointToSegment(x, y, wb.points[i].x, wb.points[i].y, wb.points[i + 1].x, wb.points[i + 1].y) <= reach) {
          return true;
        }
      }
    }
  }
  return false;
}

// =========================================================================
// STEALTH BUSHES & ALARM-SPOILER-FREE PROMPTS
// =========================================================================
export function isInStealthBush(x: number, y: number, flora: DecorFlora[]): boolean {
  for (const fl of flora) {
    if (fl.kind !== 'dense_bush') continue;
    if (Math.hypot(x - fl.x, y - fl.y) <= fl.radius + 8) return true;
  }
  return false;
}

export function getDoorPrompt(door: Pick<DoorObj, 'broken' | 'welded' | 'locked' | 'open' | 'alarmed' | 'alarmDisarmed' | 'alarmInspected'>): string {
  if (door.broken) return 'Puerta rota (reparar con Martillo)';
  if (door.welded) return 'Puerta soldada';
  if (door.locked) return '[E] Forzar cerradura';
  if (door.open) return '[E] Cerrar puerta';
  if (door.alarmInspected && door.alarmed && !door.alarmDisarmed) {
    return '[E] Abrir puerta (Alarma detectada)';
  }
  return '[E] Abrir puerta';
}

export function getVehiclePrompt(prop: Pick<WorldProp, 'vehicleType' | 'alarmArmed' | 'alarmInspected'>): string {
  const labels: Record<VehicleType, string> = {
    sedan: 'sedán',
    pickup: 'camioneta',
    van: 'furgoneta',
    ambulance: 'ambulancia',
    police_car: 'patrulla',
    cargo_truck: 'camión',
  };
  const name = prop.vehicleType ? labels[prop.vehicleType] : 'vehículo';
  if (prop.alarmInspected && prop.alarmArmed) {
    return `[E] Revisar ${name} (Alarma detectada)`;
  }
  return `[E] Revisar ${name}`;
}

export function rollVehicleLoot(
  vehicleType: VehicleType | undefined,
  rng: () => number = Math.random
): Array<{ itemId: ItemId; count: number }> {
  const r = rng();
  if (r < 0.44) return [];
  switch (vehicleType) {
    case 'ambulance':
      return [{ itemId: pickFrom(['bandage', 'medkit', 'ethyl_alcohol', 'purified_water', 'water_tabs'] as ItemId[], rng), count: 1 }];
    case 'police_car':
      return [{ itemId: pickFrom(['ammo', 'flashlight', 'batteries', 'whistle', 'pistol'] as ItemId[], rng), count: r > 0.8 ? 4 : 1 }];
    case 'van':
      return [{ itemId: pickFrom(['canned_beans', 'canned_soup', 'water_bottle', 'duct_tape', 'wrench'] as ItemId[], rng), count: 1 }];
    case 'cargo_truck':
      return rng() < 0.22
        ? [{ itemId: 'sledgehammer', count: 1 }]
        : [{ itemId: pickFrom(['wood_planks', 'bricks', 'cement_bag', 'sheet_metal', 'nails'] as ItemId[], rng), count: 2 + Math.floor(rng() * 3) }];
    case 'pickup':
      return [{ itemId: pickFrom(['scrap', 'gasoline', 'rope', 'hammer', 'waterproof_tarp'] as ItemId[], rng), count: 1 }];
    default:
      return [{ itemId: pickFrom(['scrap', 'gasoline', 'matches', 'cloth_scraps', 'water_bottle'] as ItemId[], rng), count: 1 }];
  }
}

export function rollCampsiteLoot(rng: () => number = Math.random): Array<{ itemId: ItemId; count: number }> {
  const r = rng();
  if (r < 0.36) return [];
  const pool: ItemId[] = [
    'canteen',
    'flashlight',
    'batteries',
    'matches',
    'lighter',
    'rope',
    'waterproof_tarp',
    'swiss_knife',
    'canned_beans',
    'mre_ration',
    'water_tabs',
    'charcoal',
    'dirty_water',
  ];
  return [{ itemId: pickFrom(pool, rng), count: 1 }];
}

// --- Verticality (Jump/Platforms), Crouch/Low Passages, Breakable Walls & Stamina ---

export const PLAYER_STAND_HEIGHT = 1.7;
export const PLAYER_CROUCH_HEIGHT = 0.85;
export const GRAVITY_MPS2 = 19.2;
export const JUMP_VELOCITY_MPS = 7.7;
export const JUMP_STAMINA_COST = 16;
export const SHOVE_STAMINA_COST = 18;
export const HEAVY_SWING_STAMINA_COST = 14;
export const SPRINT_STAMINA_DRAIN_PER_SEC = 21;

export function getGroundHeightAt(
  x: number,
  y: number,
  radius: number,
  currentZ: number,
  platforms: ElevationPlatform[]
): number {
  let maxTop = 0;
  for (const pl of platforms) {
    if (
      x + radius * 0.65 > pl.x &&
      x - radius * 0.65 < pl.x + pl.w &&
      y + radius * 0.65 > pl.y &&
      y - radius * 0.65 < pl.y + pl.h
    ) {
      // Allow stepping/landing onto platform if current feet height can reach top (with generous parkour ledge step)
      if (currentZ >= pl.heightM - 0.38 && pl.heightM > maxTop) {
        maxTop = pl.heightM;
      }
    }
  }
  return maxTop;
}

export function isBlockedByPlatformSide(
  x: number,
  y: number,
  radius: number,
  entityZ: number,
  platforms: ElevationPlatform[]
): boolean {
  for (const pl of platforms) {
    if (
      x + radius > pl.x &&
      x - radius < pl.x + pl.w &&
      y + radius > pl.y &&
      y - radius < pl.y + pl.h
    ) {
      // Entity can walk on top if feet are high enough; otherwise side is solid
      if (entityZ < pl.heightM - 0.38) {
        return true;
      }
    }
  }
  return false;
}

export function isBlockedByLowPassage(
  x: number,
  y: number,
  radius: number,
  entityHeight: number,
  entityZ: number,
  lowPassages: LowPassage[],
  breakableWalls: BreakableWall[]
): boolean {
  for (const lp of lowPassages) {
    if (
      x + radius > lp.x &&
      x - radius < lp.x + lp.w &&
      y + radius > lp.y &&
      y - radius < lp.y + lp.h
    ) {
      // Pass over the top if jumping/standing above topHeightM, or pass under if crouched below clearanceM
      if (entityZ >= lp.topHeightM - 0.25) continue;
      if (entityZ + entityHeight > lp.clearanceM + 0.02) {
        return true;
      }
    }
  }
  // Broken 'low_crouch' breakable walls leave a concrete/brick lintel requiring crouch
  for (const bw of breakableWalls) {
    if (!bw.broken || bw.openingType !== 'low_crouch') continue;
    if (
      x + radius > bw.x &&
      x - radius < bw.x + bw.w &&
      y + radius > bw.y &&
      y - radius < bw.y + bw.h
    ) {
      if (entityZ + entityHeight > 1.05) {
        return true;
      }
    }
  }
  return false;
}

export function isInsideLowPassage(
  x: number,
  y: number,
  radius: number,
  lowPassages: LowPassage[],
  breakableWalls: BreakableWall[]
): boolean {
  for (const lp of lowPassages) {
    if (
      x + radius > lp.x &&
      x - radius < lp.x + lp.w &&
      y + radius > lp.y &&
      y - radius < lp.y + lp.h
    ) {
      return true;
    }
  }
  for (const bw of breakableWalls) {
    if (!bw.broken || bw.openingType !== 'low_crouch') continue;
    if (
      x + radius > bw.x &&
      x - radius < bw.x + bw.w &&
      y + radius > bw.y &&
      y - radius < bw.y + bw.h
    ) {
      return true;
    }
  }
  return false;
}

export function isBlockedByBreakableWall(
  x: number,
  y: number,
  radius: number,
  breakableWalls: BreakableWall[]
): boolean {
  for (const bw of breakableWalls) {
    if (bw.broken) continue;
    if (
      x + radius > bw.x &&
      x - radius < bw.x + bw.w &&
      y + radius > bw.y &&
      y - radius < bw.y + bw.h
    ) {
      return true;
    }
  }
  return false;
}

export function damageBreakableWall(
  wall: BreakableWall,
  dmg: number
): { broke: boolean; remainingHp: number } {
  if (wall.broken) return { broke: false, remainingHp: 0 };
  wall.hp = Math.max(0, wall.hp - dmg);
  if (wall.hp <= 0) {
    wall.broken = true;
    return { broke: true, remainingHp: 0 };
  }
  return { broke: false, remainingHp: wall.hp };
}

export function spendStamina(player: PlayerState, amount: number): boolean {
  if (player.exhausted) return false;
  if (player.stamina < amount) {
    player.stamina = 0;
    player.exhausted = true;
    player.exhaustTimer = 0.6;
    return false;
  }
  player.stamina = Math.max(0, player.stamina - amount);
  if (player.stamina <= 0.1) {
    player.stamina = 0;
    player.exhausted = true;
    player.exhaustTimer = 0.6;
  }
  return true;
}

export function stepStamina(
  player: PlayerState,
  dt: number,
  wantsSprint: boolean,
  isMoving: boolean
): { sprinting: boolean; becameExhausted: boolean } {
  let becameExhausted = false;
  const maxS = player.maxStamina || 100;
  player.maxStamina = maxS;

  if (player.exhaustTimer > 0) {
    player.exhaustTimer = Math.max(0, player.exhaustTimer - dt);
  }

  const canSprint = wantsSprint && isMoving && !player.isCrouching && !player.exhausted && player.stamina > 1;
  if (canSprint) {
    player.isSprinting = true;
    player.stamina = Math.max(0, player.stamina - SPRINT_STAMINA_DRAIN_PER_SEC * dt);
    if (player.stamina <= 0.1) {
      player.stamina = 0;
      player.exhausted = true;
      player.exhaustTimer = 0.7;
      player.isSprinting = false;
      becameExhausted = true;
    }
    return { sprinting: true, becameExhausted };
  }

  player.isSprinting = false;
  // Smart regen scaled by hunger & thirst
  let regenRate = isMoving ? (player.isCrouching ? 16 : 11.5) : 22;
  if (player.hunger < 25 || player.thirst < 25) regenRate *= 0.45;
  else if (player.hunger < 50 || player.thirst < 50) regenRate *= 0.72;
  if (player.exhausted) regenRate *= 0.85;

  player.stamina = Math.min(maxS, player.stamina + regenRate * dt);
  if (player.exhausted && player.stamina >= maxS * 0.25) {
    player.exhausted = false;
  }
  return { sprinting: false, becameExhausted };
}

export function stepPlayerVerticality(
  player: PlayerState,
  dt: number,
  groundZ: number,
  wantsJump: boolean,
  ceilingTopM?: number
): { jumped: boolean; landed: boolean; impactSpeed: number } {
  let jumped = false;
  let landed = false;
  let impactSpeed = 0;

  // Trigger jump when grounded & not crouched inside a tight gap & not exhausted
  if (wantsJump && player.onGround && !player.exhausted && player.stamina >= JUMP_STAMINA_COST * 0.65) {
    player.stamina = Math.max(0, player.stamina - JUMP_STAMINA_COST);
    if (player.stamina <= 0.1) {
      player.stamina = 0;
      player.exhausted = true;
      player.exhaustTimer = 0.5;
    }
    player.vz = JUMP_VELOCITY_MPS;
    player.onGround = false;
    player.peakFallSpeed = 0;
    jumped = true;
  }

  // If walked off a platform ledge, start falling
  if (player.onGround && player.z > groundZ + 0.04) {
    player.onGround = false;
    player.peakFallSpeed = 0;
  }

  if (!player.onGround) {
    player.vz -= GRAVITY_MPS2 * dt;
    if (player.vz < 0 && -player.vz > player.peakFallSpeed) {
      player.peakFallSpeed = -player.vz;
    }
    let nextZ = player.z + player.vz * dt;
    if (ceilingTopM !== undefined && nextZ + player.colliderHeight > ceilingTopM && player.vz > 0) {
      nextZ = Math.max(groundZ, ceilingTopM - player.colliderHeight);
      player.vz = 0;
    }
    if (nextZ <= groundZ) {
      impactSpeed = Math.max(player.peakFallSpeed, -player.vz);
      player.z = groundZ;
      player.vz = 0;
      player.onGround = true;
      player.peakFallSpeed = 0;
      landed = true;
    } else {
      player.z = nextZ;
    }
  } else {
    player.z = groundZ;
    player.vz = 0;
  }

  return { jumped, landed, impactSpeed };
}

// --- Multi-Floor Buildings, Stairwells, Ceilings & 3D Wall Blocking ---

export const BUILDING_FLOOR_HEIGHT_M = 3.4;
export const BUILDING_SLAB_THICKNESS_M = 0.22;

export function isInsideStairwellRect(x: number, y: number, st: StairwellDef, pad = 0): boolean {
  return x >= st.x - pad && x <= st.x + st.w + pad && y >= st.y - pad && y <= st.y + st.h + pad;
}

/**
 * Returns the exact ramp elevation (meters) when standing inside a stairwell,
 * linearly interpolating from `fromFloor * 3.4` to `toFloor * 3.4` along `dir`.
 */
export function getStairwellHeightAt(x: number, y: number, st: StairwellDef): number {
  let t = 0;
  if (st.dir === 'e') {
    t = (x - st.x) / Math.max(1, st.w);
  } else if (st.dir === 'w') {
    t = 1 - (x - st.x) / Math.max(1, st.w);
  } else if (st.dir === 's') {
    t = (y - st.y) / Math.max(1, st.h);
  } else {
    t = 1 - (y - st.y) / Math.max(1, st.h);
  }
  const clamped = Math.max(0, Math.min(1, t));
  const y0 = st.fromFloor * BUILDING_FLOOR_HEIGHT_M;
  const y1 = st.toFloor * BUILDING_FLOOR_HEIGHT_M;
  return y0 + (y1 - y0) * clamped;
}

/**
 * Computes the highest walkable surface elevation below (or within step-up tolerance of) `currentZ`
 * across outdoor platforms, building upper slabs (with exact stairwell cutouts), stairwell ramps, and balconies.
 */
export function getMultiFloorSurfaceAt(
  x: number,
  y: number,
  radius: number,
  currentZ: number,
  buildings: Building[],
  platforms: ElevationPlatform[]
): number {
  let best = getGroundHeightAt(x, y, radius, currentZ, platforms);
  const stepTol = 0.58;

  for (const b of buildings) {
    const floors = b.floors ?? 1;
    // Check balcony first (even if outside main building footprint)
    if (b.balcony) {
      const bal = b.balcony;
      const balY = bal.floor * BUILDING_FLOOR_HEIGHT_M;
      if (
        x + radius * 0.5 > bal.x &&
        x - radius * 0.5 < bal.x + bal.w &&
        y + radius * 0.5 > bal.y &&
        y - radius * 0.5 < bal.y + bal.h &&
        currentZ >= balY - stepTol &&
        balY > best
      ) {
        best = balY;
      }
    }

    if (floors <= 1) continue;
    const insideX = x + radius * 0.45 > b.x && x - radius * 0.45 < b.x + b.w;
    const insideY = y + radius * 0.45 > b.y && y - radius * 0.45 < b.y + b.h;
    if (!insideX || !insideY) continue;

    // Stairwell ramp colliders
    if (b.stairwells) {
      for (const st of b.stairwells) {
        if (isInsideStairwellRect(x, y, st, 2)) {
          const rampY = getStairwellHeightAt(x, y, st);
          if (currentZ >= rampY - 0.85 && rampY <= currentZ + 0.95 && rampY > best) {
            best = rampY;
          }
        }
      }
    }

    // Upper floor solid slabs with exact stairwellHole cutouts
    for (let f = 1; f < floors; f++) {
      const slabY = f * BUILDING_FLOOR_HEIGHT_M;
      if (currentZ < slabY - stepTol) continue;
      let inHole = false;
      if (b.stairwells) {
        for (const st of b.stairwells) {
          if (st.toFloor === f && isInsideStairwellRect(x, y, st, -3)) {
            inHole = true;
            break;
          }
        }
      }
      if (!inHole && slabY > best) {
        best = slabY;
      }
    }
  }

  return best;
}

/**
 * Returns the bottom height (meters) of the permanent interior ceiling directly above `(x, y)`
 * for the entity's current floor, or `undefined` when outdoors or rising inside an open stairwell cutout.
 */
export function getInteriorCeilingAt(
  x: number,
  y: number,
  currentZ: number,
  buildings: Building[]
): number | undefined {
  for (const b of buildings) {
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
    const floors = b.floors ?? 1;
    const currentFloor = Math.max(0, Math.floor((currentZ + 0.35) / BUILDING_FLOOR_HEIGHT_M));
    if (currentFloor >= floors) continue;
    // Allow upward passage through a stairwell cutout opening to the floor above
    if (b.stairwells) {
      for (const st of b.stairwells) {
        if (st.fromFloor === currentFloor && isInsideStairwellRect(x, y, st, 6)) {
          return undefined;
        }
      }
    }
    return (currentFloor + 1) * BUILDING_FLOOR_HEIGHT_M - BUILDING_SLAB_THICKNESS_M;
  }
  return undefined;
}

/**
 * Full 3D AABB check for solid building walls (0.25m thick, 3.4m tall per floor).
 * Guarantees players can NEVER jump over a building wall even from adjacent low props.
 */
export function isBlockedByBuildingWall3D(
  x: number,
  y: number,
  radius: number,
  entityZ: number,
  _entityHeight: number,
  b: Building,
  wallHeight = BUILDING_FLOOR_HEIGHT_M
): boolean {
  const totalWallTop = (b.floors ?? 1) * wallHeight;
  if (entityZ >= totalWallTop - 0.05) return false;
  const near = x > b.x - 40 && x < b.x + b.w + 40 && y > b.y - 40 && y < b.y + b.h + 40;
  if (!near) return false;
  const checkFloor = Math.floor((entityZ + 0.3) / wallHeight);

  // Outer perimeter walls exist on ALL floors (no jumping over walls on upper stories either!)
  const wallThick = 14;
  if (checkFloor >= 1 && checkFloor < (b.floors ?? 1)) {
    const onOuter =
      Math.abs(x - b.x) < radius + wallThick ||
      Math.abs(x - (b.x + b.w)) < radius + wallThick ||
      Math.abs(y - b.y) < radius + wallThick ||
      Math.abs(y - (b.y + b.h)) < radius + wallThick;
    // Allow doorway to balcony on balcony floor
    if (b.balcony && b.balcony.floor === checkFloor) {
      const bal = b.balcony;
      const inBalDoor = x > bal.x + 12 && x < bal.x + bal.w - 12 && Math.abs(y - (b.y + b.h)) < radius + wallThick + 4;
      if (onOuter && !inBalDoor) return true;
    } else if (onOuter) {
      return true;
    }
    return false;
  }

  for (const w of b.walls) {
    const cx = Math.max(w.x, Math.min(x, w.x + w.w));
    const cy = Math.max(w.y, Math.min(y, w.y + w.h));
    if ((x - cx) ** 2 + (y - cy) ** 2 < radius * radius) return true;
  }
  for (const d of b.doors) {
    if (d.open || d.broken) continue;
    const cx = Math.max(d.x, Math.min(x, d.x + d.w));
    const cy = Math.max(d.y, Math.min(y, d.y + d.h));
    if ((x - cx) ** 2 + (y - cy) ** 2 < radius * radius) return true;
  }
  return false;
}

/**
 * Full multi-floor vertical physics solver combining stairwell slopes, floor slabs with cutouts,
 * exterior balconies, outdoor parkour platforms, and permanent interior ceiling collision.
 */
export function resolveVerticalPhysics(
  player: PlayerState,
  dt: number,
  buildings: Building[],
  platforms: ElevationPlatform[],
  wantsJump: boolean
): { jumped: boolean; landed: boolean; impactSpeed: number; surfaceZ: number; ceilingTopM?: number } {
  const surfaceZ = getMultiFloorSurfaceAt(player.x, player.y, player.radius, player.z, buildings, platforms);
  const ceilingTopM = getInteriorCeilingAt(player.x, player.y, player.z, buildings);
  const res = stepPlayerVerticality(player, dt, surfaceZ, wantsJump, ceilingTopM);
  return { ...res, surfaceZ, ceilingTopM };
}



