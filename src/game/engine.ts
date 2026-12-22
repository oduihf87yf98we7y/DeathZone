import {
  ActiveNoiseBeacon,
  ActiveOverlay,
  BreakableWall,
  Campsite,
  DoorObj,
  ElevationPlatform,
  FurnitureObj,
  GamePhase,
  GameStats,
  GroundLoot,
  InventorySlot,
  ItemId,
  MicroZoneState,
  NoiseType,
  PlayerState,
  PlayerStructure,
  Projectile,
  SaveData,
  SoundWave,
  Survivor,
  SurvivorOrder,
  WorldObstacle,
  WorldProp,
  Zombie,
} from './types';
import {
  addItemToInventory,
  applyNoiseToZombie,
  canZombieSeePlayer,
  computeZombieVisionRange,
  consumeItem,
  consumePlayerItem,
  countItem,
  craftRecipe,
  createEmptyPlayer,
  createInitialMicroZones,
  damageBreakableWall,
  damageSlotDurability,
  ensureSlotDurability,
  executeTrade,
  findDoorwayStep,
  FOG_GRID_SIZE,
  getDoorBashDamage,
  getDoorMaxHp,
  getDoorPrompt,
  getGroundHeightAt,
  getVehiclePrompt,
  getWaterStateAt,
  getZoneAt,
  hasBuildingLineOfSight,
  hasInteriorLineOfSight,
  HEAVY_SWING_STAMINA_COST,
  isBlockedByBreakableWall,
  isBlockedByBuildingWall3D,
  isBlockedByLowPassage,
  isBlockedByPlatformSide,
  isInsideBuilding,
  isInsideLowPassage,
  isInStealthBush,
  isNearWaterShore,
  ITEM_DEFS,
  parseSaveData,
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
  SAVE_STORAGE_KEY,
  SHOVE_STAMINA_COST,
  spendStamina,
  stepPlayerVerticality,
  stepStamina,
  stepSurvivalNeeds,
  TOOL_MODES,
  TRADE_OFFERS,
  WORLD_SIZE,
} from './rules';
import { generateWorld, WorldData } from './worldGen';
import { drawMinimap, FloatingText, Particle } from './renderer';
import { SoundFX } from './sound';
import { Deathzone3D } from './scene3d/Deathzone3D';
import { CameraMode } from './scene3d/constants';

export interface HudSnapshot {
  phase: GamePhase;
  overlay: ActiveOverlay;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  exhausted: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  onGround: boolean;
  elevationM: number;
  inLowPassage: boolean;
  canInteract: boolean;
  hunger: number;
  thirst: number;
  stress: number;
  bleeding: boolean;
  sick: boolean;
  flashlightBattery: number;
  flashlightOn: boolean;
  toolModeIdx: number;
  nearFire: boolean;
  inStealthBush: boolean;
  waterState: 'land' | 'bridge' | 'ford' | 'shallow' | 'deep';
  interactPrompt: string | null;
  zoomActive: boolean;
  hasBackpack: boolean;
  selectedHotbar: number;
  hotbar: Array<InventorySlot | null>;
  backpack: Array<InventorySlot | null>;
  zoneName: string;
  macroName: string;
  zoneDanger: number;
  zoneCleared: boolean;
  zoneKills: number;
  zoneTargetKills: number;
  dayCount: number;
  timeOfDay: number;
  unlockedRecipes: string[];
  communityWoodStored: number;
  survivors: Array<{ id: string; name: string; role: Survivor['role']; recruited: boolean; aiOrder: SurvivorOrder; taskState?: string }>;
  zones: MicroZoneState[];
  stats: GameStats;
  toastMessage: string | null;
  playerX: number;
  playerY: number;
  baseX: number;
  baseY: number;
  muted: boolean;
  cameraMode: CameraMode;
}

export class SaveManager {
  public static hasSave(): boolean {
    try {
      return Boolean(parseSaveData(localStorage.getItem(SAVE_STORAGE_KEY)));
    } catch {
      return false;
    }
  }

  public static load(): SaveData | null {
    try {
      return parseSaveData(localStorage.getItem(SAVE_STORAGE_KEY));
    } catch {
      return null;
    }
  }

  public static save(data: SaveData): boolean {
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }
}

export class GameEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private scene3d: Deathzone3D;
  public sound = new SoundFX();

  public phase: GamePhase = 'title';
  public overlay: ActiveOverlay = 'none';

  private world!: WorldData;
  public player!: PlayerState;
  public structures: PlayerStructure[] = [];
  public groundLoot: GroundLoot[] = [];
  public projectiles: Projectile[] = [];
  public soundWaves: SoundWave[] = [];
  private activeBeacons: ActiveNoiseBeacon[] = [];
  private stepNoiseCooldown = 0;
  public fogGrid = new Uint8Array(FOG_GRID_SIZE * FOG_GRID_SIZE);
  public unlockedRecipes = new Set<string>(['craft_bandage', 'craft_campfire']);
  public communityWoodStored = 0;
  private inStealthBush = false;
  private currentWaterState: 'land' | 'bridge' | 'ford' | 'shallow' | 'deep' = 'land';
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  public stats: GameStats = {
    daysSurvived: 1,
    zombiesKilled: 0,
    zonesCleared: 0,
    survivorsRecruited: 0,
    blueprintsUnlocked: 0,
    itemsCrafted: 0,
  };

  public baseX = 1800;
  public baseY = 2400;
  public timeOfDay = 0.02; // Starts completely dark at night with zero flashlight
  public dayCount = 1;
  private elapsed = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private autoSaveTimer = 0;
  private rafId = 0;
  private timeoutId = 0;
  private lastTimestamp = 0;
  private uid = 50000;

  // Camera
  private cameraX = 1800;
  private cameraY = 2400;
  private titleTourAngle = 0;

  // Input state
  private keysHeld = new Set<string>();
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private hasPointerMoved = false;
  private mouseDown = false;
  private attackBuffered = 0;
  private strobeFlashTimer = 0;
  private heartbeatTimer = 0;
  private groanCooldown = 0;
  private stingerCooldown = 0;
  private breathingCooldown = 0;
  private ambientCreakCooldown = 12;

  // Zero-GC Pools
  private particles: Particle[] = Array.from({ length: 256 }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 4,
    color: '#FFF',
    life: 0,
    maxLife: 1,
    outline: true,
  }));
  private particleCursor = 0;

  private floatingTexts: FloatingText[] = Array.from({ length: 40 }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -24,
    text: '',
    color: '#FFF',
    life: 0,
    maxLife: 1,
  }));
  private textCursor = 0;

  private toastMessage: string | null = null;
  private toastTimer = 0;
  private onHudSync: (snap: HudSnapshot) => void;
  private hudSyncTimer = 0;
  private lastHudKey = '';
  private minimapTimer = 0;
  private needsRender = true;

  public hpBarEl: HTMLDivElement | null = null;
  public hungerBarEl: HTMLDivElement | null = null;
  public thirstBarEl: HTMLDivElement | null = null;
  public staminaBarEl: HTMLDivElement | null = null;

  private jumpBuffered = 0;
  private mobileSprintToggle = false;
  private mobileCrouchToggle = false;
  private ctrlHeld = false;
  private runStepSoundTimer = 0;
  private crouchForcedBlocked = false;
  private inLowPassage = false;

  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerLocked = false;
  private cameraMode: CameraMode = 'first';

  constructor(container: HTMLElement, onHudSync: (snap: HudSnapshot) => void) {
    this.container = container;
    this.scene3d = new Deathzone3D(container);
    this.canvas = this.scene3d.domElement;
    this.onHudSync = onHudSync;

    this.initFreshWorld();
    this.bindEvents();
  }

  public lookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing' || this.overlay !== 'none') return;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dx) > 120 || Math.abs(dy) > 120) return;
    const limit = 1.45;
    this.player.angle += dx * 0.0046;
    this.scene3d.firstPersonPitch = Math.max(-limit, Math.min(limit, this.scene3d.firstPersonPitch - dy * 0.0038));
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.scene3d.toggleCameraMode();
    if (this.cameraMode === 'third' && document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.sound.play('ui');
    this.showToast(this.cameraMode === 'first' ? 'Vista: Primera persona [V]' : 'Vista: Tercera persona [V]');
    this.emitHud();
    return this.cameraMode;
  }

  public setMinimapCanvas(el: HTMLCanvasElement | null): void {
    this.minimapCanvas = el;
    if (el && this.phase === 'playing') {
      drawMinimap(
        el,
        this.world.zones,
        this.fogGrid,
        this.player.x,
        this.player.y,
        this.baseX,
        this.baseY
      );
    }
  }

  private nextId(prefix: string): string {
    return `${prefix}_${this.uid++}`;
  }

  private initFreshWorld(): void {
    const zones = createInitialMicroZones();
    this.world = generateWorld(zones, 42069);
    this.baseX = this.world.spawnX;
    this.baseY = this.world.spawnY;
    this.player = createEmptyPlayer(this.world.spawnX, this.world.spawnY);
    this.player.angle = 0.24;
    this.hasPointerMoved = false;
    this.structures = [];
    this.groundLoot = this.world.starterKit.map((sk) => ({
      id: this.nextId('kit'),
      x: sk.x,
      y: sk.y,
      itemId: sk.itemId,
      count: sk.count,
      bobPhase: Math.random() * 6,
    }));
    this.projectiles = [];
    this.soundWaves = [];
    this.activeBeacons = [];
    this.stepNoiseCooldown = 0;
    this.fogGrid.fill(0);
    this.unlockedRecipes = new Set(['craft_bandage', 'craft_campfire']);
    this.communityWoodStored = 0;
    this.inStealthBush = false;
    this.currentWaterState = 'land';
    // Pitch dark midnight start, bare-handed, zero flashlight!
    this.timeOfDay = 0.02;
    this.dayCount = 1;
    this.stats = {
      daysSurvived: 1,
      zombiesKilled: 0,
      zonesCleared: 0,
      survivorsRecruited: 0,
      blueprintsUnlocked: 0,
      itemsCrafted: 0,
    };
    revealFogAround(this.fogGrid, this.world.zones, this.player.x, this.player.y, 680);
    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
  }

  public startNewGame(fromUserGesture = true): void {
    if (fromUserGesture) this.sound.unlock();
    if (!this.sound.muted) this.sound.startHorrorAmbience(0.038);
    this.initFreshWorld();
    this.phase = 'playing';
    this.overlay = 'none';
    document.body.dataset.state = 'playing';
    this.clearInputs();
    this.minimapTimer = 0.25;
    this.showToast('Señal perdida. Estás en tu casa: recoge Mochila, Navaja y comida con [E].');
    this.emitHud();
  }

  public continueGame(): boolean {
    const data = SaveManager.load();
    if (!data) return false;
    this.sound.unlock();
    if (!this.sound.muted) this.sound.startHorrorAmbience(0.038);
    this.initFreshWorld();

    this.timeOfDay = data.timeOfDay;
    this.dayCount = data.dayCount;
    this.baseX = data.baseX;
    this.baseY = data.baseY;
    this.player.x = data.player.x;
    this.player.y = data.player.y;
    this.player.hp = data.player.hp;
    this.player.hunger = data.player.hunger;
    this.player.thirst = data.player.thirst;
    this.player.stress = data.player.stress ?? 0;
    this.player.bleeding = data.player.bleeding ?? false;
    this.player.sick = data.player.sick ?? false;
    this.player.flashlightBattery = data.player.flashlightBattery ?? 0;
    this.player.flashlightOn = data.player.flashlightOn ?? false;
    this.player.hasBackpack = data.player.hasBackpack;
    this.player.selectedHotbar = data.player.selectedHotbar;
    this.player.hotbar = data.player.hotbar;
    this.player.backpack = data.player.backpack;
    for (const s of this.player.hotbar) if (s) ensureSlotDurability(s);
    for (const s of this.player.backpack) if (s) ensureSlotDurability(s);
    this.unlockedRecipes = new Set(data.unlockedRecipes);
    this.structures = data.structures ?? [];
    this.stats = data.stats ?? this.stats;
    this.communityWoodStored = data.communityWoodStored ?? 0;

    const lootedSet = new Set(data.lootedFurnitureIds ?? []);
    const disSet = new Set(data.disassembledFurnitureIds ?? []);
    const doorSet = new Set(data.openedDoorIds ?? []);
    const brokenDoorSet = new Set(data.brokenDoorIds ?? []);
    const inspectedDoorSet = new Set(data.inspectedDoorIds ?? []);
    for (const b of this.world.buildings) {
      for (const f of b.furniture) {
        if (lootedSet.has(f.id)) f.looted = true;
        if (disSet.has(f.id)) f.disassembled = true;
      }
      for (const d of b.doors) {
        d.maxHp = getDoorMaxHp(d);
        if (inspectedDoorSet.has(d.id)) d.alarmInspected = true;
        if (brokenDoorSet.has(d.id)) {
          d.broken = true;
          d.open = true;
          d.locked = false;
          d.welded = false;
          d.hp = 0;
        } else if (doorSet.has(d.id)) {
          d.open = true;
          d.locked = false;
        }
      }
    }

    const lootedTentSet = new Set(data.lootedTentIds ?? []);
    const lootedCampCrateSet = new Set(data.lootedCampCrateIds ?? []);
    const litCampfireSet = new Set(data.litCampfireIds ?? []);
    for (const c of this.world.campsites) {
      if (lootedCampCrateSet.has(c.id)) c.crateLooted = true;
      if (litCampfireSet.has(c.id)) {
        c.fireLit = true;
        c.fireFuel = 120;
      }
      for (const t of c.tents) {
        if (lootedTentSet.has(t.id)) t.looted = true;
      }
    }

    const resObs = new Set(data.resolvedObstacleIds ?? []);
    for (const obs of this.world.obstacles) {
      if (resObs.has(obs.id)) {
        obs.resolved = true;
        obs.solid = false;
      }
    }

    const brokenWallSet = new Set(data.brokenWallIds ?? []);
    const damagedWalls = data.damagedWalls ?? {};
    for (const bw of this.world.breakableWalls) {
      if (brokenWallSet.has(bw.id)) {
        bw.broken = true;
        bw.hp = 0;
      } else if (damagedWalls[bw.id] !== undefined) {
        bw.hp = Math.max(1, Math.min(bw.maxHp, damagedWalls[bw.id]));
      }
    }
    const lootedChestSet = new Set(data.lootedPlatformChestIds ?? []);
    for (const pl of this.world.platforms) {
      if (pl.chest && lootedChestSet.has(pl.id)) {
        pl.chest.looted = true;
      }
    }

    for (const zs of data.zones) {
      const target = this.world.zones.find((z) => z.id === zs.id);
      if (target) {
        target.zombiesKilled = zs.zombiesKilled;
        target.cleared = zs.cleared;
        target.discovered = zs.discovered ?? (zs.zombiesKilled > 0 || zs.blacksmithDiscovered);
        target.blacksmithDiscovered = zs.blacksmithDiscovered;
        target.blueprintClaimed = zs.blueprintClaimed;
      }
    }

    if (Array.isArray(data.exploredFogCells) && data.exploredFogCells.length === this.fogGrid.length) {
      for (let i = 0; i < this.fogGrid.length; i++) {
        this.fogGrid[i] = data.exploredFogCells[i] ? 1 : 0;
      }
    } else {
      this.fogGrid.fill(0);
    }
    revealFogAround(this.fogGrid, this.world.zones, this.player.x, this.player.y, 680);

    const recIds = new Set(data.recruitedSurvivors.map((s) => s.id));
    for (const s of this.world.survivors) {
      if (recIds.has(s.id)) {
        const saved = data.recruitedSurvivors.find((x) => x.id === s.id)!;
        s.recruited = true;
        s.scared = false;
        s.aiOrder = saved.aiOrder ?? 'defend';
        s.x = saved.x;
        s.y = saved.y;
        s.homeX = this.baseX;
        s.homeY = this.baseY;
      }
    }

    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.phase = 'playing';
    this.overlay = 'none';
    document.body.dataset.state = 'playing';
    this.clearInputs();
    this.showToast('Partida cargada correctamente.');
    this.emitHud();
    return true;
  }

  public saveGame(manual = false): boolean {
    const lootedFurnitureIds: string[] = [];
    const disassembledFurnitureIds: string[] = [];
    const openedDoorIds: string[] = [];
    const brokenDoorIds: string[] = [];
    const inspectedDoorIds: string[] = [];
    for (const b of this.world.buildings) {
      for (const f of b.furniture) {
        if (f.lootable && f.looted) lootedFurnitureIds.push(f.id);
        if (f.disassembled) disassembledFurnitureIds.push(f.id);
      }
      for (const d of b.doors) {
        if (d.broken) brokenDoorIds.push(d.id);
        else if (d.open) openedDoorIds.push(d.id);
        if (d.alarmInspected) inspectedDoorIds.push(d.id);
      }
    }
    const lootedTentIds: string[] = [];
    const lootedCampCrateIds: string[] = [];
    const litCampfireIds: string[] = [];
    for (const c of this.world.campsites) {
      if (c.crateLooted) lootedCampCrateIds.push(c.id);
      if (c.fireLit) litCampfireIds.push(c.id);
      for (const t of c.tents) {
        if (t.looted) lootedTentIds.push(t.id);
      }
    }
    const resolvedObstacleIds = this.world.obstacles.filter((o) => o.resolved).map((o) => o.id);
    const brokenWallIds = this.world.breakableWalls.filter((w) => w.broken).map((w) => w.id);
    const damagedWalls: Record<string, number> = {};
    for (const w of this.world.breakableWalls) {
      if (!w.broken && w.hp < w.maxHp) damagedWalls[w.id] = w.hp;
    }
    const lootedPlatformChestIds = this.world.platforms.filter((pl) => pl.chest?.looted).map((pl) => pl.id);

    const payload: SaveData = {
      version: 1,
      savedAt: Date.now(),
      timeOfDay: this.timeOfDay,
      dayCount: this.dayCount,
      baseX: this.baseX,
      baseY: this.baseY,
      player: {
        x: this.player.x,
        y: this.player.y,
        hp: this.player.hp,
        hunger: this.player.hunger,
        thirst: this.player.thirst,
        stress: this.player.stress,
        bleeding: this.player.bleeding,
        sick: this.player.sick,
        flashlightBattery: this.player.flashlightBattery,
        flashlightOn: this.player.flashlightOn,
        hasBackpack: this.player.hasBackpack,
        selectedHotbar: this.player.selectedHotbar,
        hotbar: this.player.hotbar,
        backpack: this.player.backpack,
      },
      unlockedRecipes: [...this.unlockedRecipes],
      structures: this.structures,
      zones: this.world.zones.map((z) => ({
        id: z.id,
        zombiesKilled: z.zombiesKilled,
        cleared: z.cleared,
        discovered: z.discovered,
        blacksmithDiscovered: z.blacksmithDiscovered,
        blueprintClaimed: z.blueprintClaimed,
      })),
      exploredFogCells: Array.from(this.fogGrid),
      recruitedSurvivors: this.world.survivors
        .filter((s) => s.recruited)
        .map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          aiOrder: s.aiOrder,
          x: s.x,
          y: s.y,
          shirtColor: s.shirtColor,
          hairColor: s.hairColor,
        })),
      lootedFurnitureIds,
      disassembledFurnitureIds,
      openedDoorIds,
      brokenDoorIds,
      inspectedDoorIds,
      lootedTentIds,
      lootedCampCrateIds,
      litCampfireIds,
      communityWoodStored: this.communityWoodStored,
      resolvedObstacleIds,
      brokenWallIds,
      damagedWalls,
      lootedPlatformChestIds,
      stats: { ...this.stats },
    };

    const ok = SaveManager.save(payload);
    if (manual && ok) {
      this.sound.play('ui');
      this.showToast('Partida guardada en almacenamiento local.');
      this.emitHud();
    }
    return ok;
  }

  public setOverlay(next: ActiveOverlay): void {
    if (this.phase !== 'playing') return;
    if (next === 'inventory' && !this.player.hasBackpack) {
      this.showToast('Necesitas encontrar una Mochila para abrir el inventario completo.');
      this.emitHud();
      return;
    }
    this.overlay = this.overlay === next ? 'none' : next;
    this.needsRender = true;
    this.clearInputs();
    this.sound.play('ui');
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      if (this.overlay !== 'none') {
        this.overlay = 'none';
        this.needsRender = true;
        this.emitHud();
        return;
      }
      this.phase = 'paused';
      this.needsRender = true;
      document.body.dataset.state = 'paused';
      this.clearInputs();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.needsRender = true;
      document.body.dataset.state = 'playing';
      this.clearInputs();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.saveGame(false);
    this.phase = 'title';
    this.overlay = 'none';
    document.body.dataset.state = 'title';
    if (!this.sound.muted) this.sound.startHorrorAmbience(0.08);
    this.clearInputs();
    this.emitHud();
  }

  public selectHotbar(idx: number): void {
    if (idx < 0 || idx >= 9) return;
    this.player.selectedHotbar = idx;
    this.player.toolModeIdx = 0;
    this.player.zoomActive = false;
    this.emitHud();
  }

  public setToolMode(idx: number): void {
    const safe = ((idx % 5) + 5) % 5;
    this.player.toolModeIdx = safe;
    this.sound.play('mode');
    this.emitHud();
  }

  public cycleToolMode(): void {
    const slot = this.player.hotbar[this.player.selectedHotbar];
    if (!slot) return;
    const modes = TOOL_MODES[slot.itemId];
    if (!modes) return;
    this.player.toolModeIdx = (this.player.toolModeIdx + 1) % modes.length;
    this.sound.play('mode');
    const mode = modes[this.player.toolModeIdx];
    this.spawnText(this.player.x, this.player.y - 26, mode.label, '#FDE047');
    this.emitHud();
  }

  public swapSlots(fromArea: 'hotbar' | 'backpack', fromIdx: number, toArea: 'hotbar' | 'backpack', toIdx: number): void {
    const srcArr = fromArea === 'hotbar' ? this.player.hotbar : this.player.backpack;
    const dstArr = toArea === 'hotbar' ? this.player.hotbar : this.player.backpack;
    if (fromArea === 'backpack' && !this.player.hasBackpack) return;
    if (toArea === 'backpack' && !this.player.hasBackpack) return;

    const a = srcArr[fromIdx];
    const b = dstArr[toIdx];
    if (a && b && a.itemId === b.itemId) {
      const maxStack = ITEM_DEFS[a.itemId].maxStack;
      if (b.count < maxStack) {
        const move = Math.min(maxStack - b.count, a.count);
        b.count += move;
        a.count -= move;
        if (a.count <= 0) srcArr[fromIdx] = null;
        this.sound.play('ui');
        this.emitHud();
        return;
      }
    }
    srcArr[fromIdx] = b;
    dstArr[toIdx] = a;
    this.sound.play('ui');
    this.emitHud();
  }

  public useSlotItem(area: 'hotbar' | 'backpack', idx: number): void {
    const arr = area === 'hotbar' ? this.player.hotbar : this.player.backpack;
    const slot = arr[idx];
    if (!slot) return;
    if (slot.itemId === 'backpack' && !this.player.hasBackpack) {
      this.player.hasBackpack = true;
      arr[idx] = null;
      this.sound.play('blueprint');
      this.showToast('¡Mochila equipada! Pulsa I o Tab para abrir tu inventario.');
      this.emitHud();
      return;
    }

    // Special instant water purification using Water Tabs
    if (slot.itemId === 'water_tabs') {
      if (countItem(this.player, 'dirty_water') > 0) {
        consumeItem(this.player, 'dirty_water', 1);
        consumeItem(this.player, 'water_tabs', 1);
        this.grantMaterial('purified_water', 1);
        this.sound.play('boil');
        this.showToast('Agua purificada al instante con pastilla potabilizadora.');
      } else {
        this.showToast('Necesitas agua sin purificar para usar la pastilla.');
      }
      this.emitHud();
      return;
    }

    // Carbon filter purifies dirty water without fire
    if (slot.itemId === 'carbon_filter') {
      if (countItem(this.player, 'dirty_water') > 0) {
        consumeItem(this.player, 'dirty_water', 1);
        this.grantMaterial('purified_water', 1);
        this.sound.play('water_fill');
        this.showToast('Agua filtrada con filtro de carbón (sin fuego).');
      } else {
        this.showToast('Necesitas agua sin purificar para filtrar.');
      }
      this.emitHud();
      return;
    }

    const res = consumePlayerItem(this.player, slot.itemId);
    if (res.ok) {
      this.player.useAnimTimer = 0.45;
      this.sound.play('pickup');
      this.spawnText(this.player.x, this.player.y - 24, res.msg, res.color);
      this.showToast(res.msg);
    } else {
      this.sound.play('ui');
      this.showToast(res.msg);
    }
    this.emitHud();
  }

  public repairSlotItem(area: 'hotbar' | 'backpack', idx: number): void {
    const arr = area === 'hotbar' ? this.player.hotbar : this.player.backpack;
    const slot = arr[idx];
    if (!slot) return;
    if (repairSlot(this.player, slot)) {
      this.sound.play('repair');
      this.showToast(`${ITEM_DEFS[slot.itemId].name} reparado al 100%.`);
      this.spawnText(this.player.x, this.player.y - 26, '¡Reparado!', '#4ADE80');
      this.emitHud();
    } else {
      this.showToast('Faltan materiales (Chatarra + Cinta o Aceite) o ya está al 100%.');
    }
  }

  public setSurvivorOrder(id: string, order: SurvivorOrder): void {
    const s = this.world.survivors.find((x) => x.id === id && x.recruited);
    if (!s) return;
    s.aiOrder = order;
    s.taskState = 'idle';
    this.sound.play('whistle');
    const labels: Record<SurvivorOrder, string> = {
      follow: 'Seguirte',
      work: 'Trabajar',
      defend: 'Defender Base',
      attack: 'Atacar Zombies',
    };
    this.showToast(`${s.name}: ${labels[order]}`);
    this.emitHud();
  }

  public setVirtualMove(dx: number, dy: number): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, dx));
    this.virtualMoveY = Math.max(-1, Math.min(1, dy));
    if (Math.hypot(dx, dy) > 0.18) {
      this.player.angle = Math.atan2(dy, dx);
    }
  }

  public triggerJump(): void {
    this.sound.unlock();
    if (this.phase === 'playing' && this.overlay === 'none') {
      this.jumpBuffered = 0.16;
    }
  }

  public toggleCrouch(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.overlay !== 'none') return;
    if (this.mobileCrouchToggle && this.inLowPassage) {
      this.showToast('Agáchate hasta salir del hueco.');
      return;
    }
    this.mobileCrouchToggle = !this.mobileCrouchToggle;
    this.player.isCrouching = this.mobileCrouchToggle;
    this.sound.play('ui');
    this.emitHud();
  }

  public toggleSprint(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.overlay !== 'none') return;
    this.mobileSprintToggle = !this.mobileSprintToggle;
    if (this.mobileSprintToggle && this.player.isCrouching && !this.inLowPassage) {
      this.mobileCrouchToggle = false;
      this.player.isCrouching = false;
    }
    this.sound.play('ui');
    this.emitHud();
  }

  public triggerPrimaryAction(): void {
    this.sound.unlock();
    if (this.phase === 'playing' && this.overlay === 'none') {
      this.attackBuffered = 0.12;
    }
  }

  public triggerInteract(): void {
    this.sound.unlock();
    if (this.phase === 'playing' && this.overlay === 'none') {
      this.tryInteract();
    }
  }

  public triggerFlashlightToggle(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.overlay !== 'none') return;
    const p = this.player;
    const hasLight = countItem(p, 'flashlight') > 0;
    if (!hasLight) {
      this.showToast('No tienes Linterna todavía. Búscala en casas o campamentos.');
      return;
    }
    if (!p.flashlightOn && p.flashlightBattery <= 0 && countItem(p, 'batteries') > 0) {
      consumeItem(p, 'batteries', 1);
      p.flashlightBattery = 50;
    }
    if (p.flashlightBattery <= 0) {
      this.showToast('Linterna sin batería: busca Pilas AA/AAA.');
      return;
    }
    p.flashlightOn = !p.flashlightOn;
    this.sound.play('ui');
    this.showToast(p.flashlightOn ? 'Linterna encendida' : 'Linterna apagada');
    this.emitHud();
  }

  public enableHorrorAmbience(): void {
    this.sound.unlock();
    if (this.phase === 'title' && !this.sound.muted) {
      this.sound.startHorrorAmbience();
    }
  }

  public stopHorrorAmbience(): void {
    this.sound.stopHorrorAmbience();
  }

  public playHoverStatic(): void {
    this.sound.play('hover_static');
  }

  public playSoundCue(kind: 'tv_beep' | 'tv_static' | 'tv_cut' | 'hover_static'): void {
    this.sound.play(kind);
  }

  public isNearLitFire(): boolean {
    const p = this.player;
    for (const s of this.structures) {
      if (s.kind === 'campfire' && s.lit !== false) {
        if (Math.hypot(s.x + s.w * 0.5 - p.x, s.y + s.h * 0.5 - p.y) < 155) return true;
      }
    }
    for (const c of this.world.campsites) {
      if (c.fireLit && Math.hypot(c.fireX - p.x, c.fireY - p.y) < 145) return true;
    }
    for (const b of this.world.buildings) {
      if (b.type !== 'blacksmith') continue;
      const forge = b.furniture.find((f) => f.kind === 'forge');
      if (forge && Math.hypot(forge.x + forge.w * 0.5 - p.x, forge.y + forge.h * 0.5 - p.y) < 165) return true;
    }
    for (const o of this.world.obstacles) {
      if (o.kind === 'fire_patch' && !o.resolved) {
        if (Math.hypot(o.x + o.w * 0.5 - p.x, o.y + o.h * 0.5 - p.y) < 145) return true;
      }
    }
    return false;
  }

  public handleCraft(recipeId: string): void {
    const recipe = RECIPE_DEFS.find((r) => r.id === recipeId);
    if (!recipe) return;
    const nearFire = this.isNearLitFire();
    if (recipe.requiresFire && !nearFire) {
      this.showToast('Acércate a una Fogata encendida o Fragua para cocinar/hervir.');
      return;
    }
    if (craftRecipe(this.player, recipe, this.unlockedRecipes, nearFire)) {
      this.stats.itemsCrafted += 1;
      this.sound.play(recipe.requiresFire ? 'boil' : 'build');
      this.showToast(`Fabricado: ${recipe.name}`);
      this.emitHud();
    }
  }

  public handleTrade(tradeId: string): void {
    const offer = TRADE_OFFERS.find((t) => t.id === tradeId);
    if (!offer) return;
    if (executeTrade(this.player, offer, this.stats.zonesCleared)) {
      this.sound.play('pickup');
      this.showToast(`Intercambio completado con ${offer.regionName}.`);
      this.emitHud();
    }
  }

  public toggleMute(): void {
    this.sound.muted = !this.sound.muted;
    if (this.sound.muted) {
      this.sound.stopHorrorAmbience();
    } else if (this.phase === 'title') {
      this.sound.startHorrorAmbience(0.08);
    } else {
      this.sound.startHorrorAmbience(0.038);
    }
    this.emitHud();
  }

  private clearInputs(): void {
    this.keysHeld.clear();
    this.mouseDown = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.ctrlHeld = false;
    this.jumpBuffered = 0;
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    if (this.cameraMode === 'first') {
      return {
        x: this.player.x + Math.cos(this.player.angle) * 200,
        y: this.player.y + Math.sin(this.player.angle) * 200,
      };
    }
    return this.scene3d.screenToGroundWorld(clientX, clientY);
  }

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.canvas.addEventListener('mousemove', this.handleMouseMove);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = () => {
    this.scene3d.resize();
    this.needsRender = true;
  };

  public destroy(): void {
    this.sound.stopHorrorAmbience();
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timeoutId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.canvas.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('resize', this.handleResize);
    this.scene3d.dispose();
  }

  private handleBlur = () => this.clearInputs();
  private handleVisibility = () => {
    if (document.hidden) this.clearInputs();
  };
  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };
  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase === 'playing' && this.overlay === 'none' && this.cameraMode === 'first') {
      const dx = this.pointerLocked ? e.movementX : (this.lastPointerX ? e.clientX - this.lastPointerX : 0);
      const dy = this.pointerLocked ? e.movementY : (this.lastPointerY ? e.clientY - this.lastPointerY : 0);
      // Discard absurd pointer-lock activation spikes (> 120 px/event)
      const isValidDelta =
        Number.isFinite(dx) &&
        Number.isFinite(dy) &&
        Math.abs(dx) <= 120 &&
        Math.abs(dy) <= 120;
      if (isValidDelta && (this.pointerLocked || this.mouseDown || Math.abs(dx) < 60)) {
        const limit = 1.45;
        this.player.angle += dx * 0.0042;
        this.scene3d.firstPersonPitch = Math.max(-limit, Math.min(limit, this.scene3d.firstPersonPitch - dy * 0.0034));
      }
    }
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.mouseScreenX = e.clientX;
    this.mouseScreenY = e.clientY;
    this.hasPointerMoved = true;
  };
  private handleMouseDown = (e: MouseEvent) => {
    this.sound.unlock();
    this.mouseScreenX = e.clientX;
    this.mouseScreenY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.phase === 'playing' && this.overlay === 'none') {
      if (this.cameraMode === 'first' && document.pointerLockElement !== this.canvas && !this.scene3d.isSoftwareGl) {
        try {
          this.canvas.requestPointerLock?.();
        } catch {
          // ignore pointer lock denials inside iframes
        }
      }
      if (e.button === 2) {
        if (!this.performShove()) {
          this.cycleToolMode();
        }
        return;
      }
      if (e.button === 0) {
        this.mouseDown = true;
        this.attackBuffered = 0.12;
      }
    }
  };
  private handleMouseUp = () => {
    this.mouseDown = false;
  };
  private handleWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' || this.overlay !== 'none') return;
    if (e.shiftKey && this.cameraMode === 'third') {
      this.scene3d.adjustZoom(e.deltaY > 0 ? 1.8 : -1.8);
      return;
    }
    const dir = e.deltaY > 0 ? 1 : -1;
    this.selectHotbar((this.player.selectedHotbar + dir + 9) % 9);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();

    if (this.phase === 'title') {
      if ((key === 'enter' || key === ' ') && this.overlay === 'none') {
        e.preventDefault();
        if (SaveManager.hasSave()) this.continueGame();
        else this.startNewGame();
      }
      return;
    }

    if (key === 'escape') {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (this.phase !== 'playing') return;

    if (key === 'i' || key === 'tab') {
      e.preventDefault();
      this.setOverlay('inventory');
      return;
    }
    if (key === 'k' || key === 'b') {
      e.preventDefault();
      this.setOverlay('crafting');
      return;
    }
    if (key === 'm') {
      e.preventDefault();
      this.setOverlay('map');
      return;
    }
    if (key === 't') {
      e.preventDefault();
      this.setOverlay('community');
      return;
    }

    if (this.overlay !== 'none') return;

    if (key === 'c' && !e.repeat) {
      e.preventDefault();
      this.toggleCrouch();
      return;
    }
    if (key === 'control') {
      this.ctrlHeld = true;
      return;
    }
    if (key >= '1' && key <= '9') {
      this.selectHotbar(Number(key) - 1);
      return;
    }
    if (key === 'v') {
      e.preventDefault();
      this.toggleCameraMode();
      return;
    }
    if (key === 'f' || key === 'r') {
      e.preventDefault();
      this.cycleToolMode();
      return;
    }
    if (key === 'e') {
      e.preventDefault();
      this.tryInteract();
      return;
    }
    if (key === ' ') {
      e.preventDefault();
      this.jumpBuffered = 0.16;
      return;
    }

    this.keysHeld.add(key);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (key === 'control') {
      this.ctrlHeld = false;
    }
    this.keysHeld.delete(key);
  };

  public startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = () => {
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const resized = this.resizeCanvasIfNeeded();
      if (resized) this.needsRender = true;

      this.update(dt);

      const activelyAnimating =
        this.phase === 'title' || (this.phase === 'playing' && this.overlay === 'none');
      if (activelyAnimating || this.needsRender) {
        this.render(dt);
        this.needsRender = false;
      }

      if (this.scene3d.isSoftwareGl) {
        this.timeoutId = this.scene3d.afterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private resizeCanvasIfNeeded(): boolean {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (Math.abs(this.scene3d.camera.aspect - w / Math.max(1, h)) > 0.001) {
      return this.scene3d.resize();
    }
    return false;
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.strobeFlashTimer = Math.max(0, this.strobeFlashTimer - dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
        this.emitHud();
      }
    }

    this.updateParticles(dt);
    this.updateSoundWaves(dt);
    this.updateActiveBeacons(dt);

    if (this.phase === 'title') {
      this.titleTourAngle += dt * 0.14;
      this.cameraX = 1800 + Math.cos(this.titleTourAngle) * 520;
      this.cameraY = 2280 + Math.sin(this.titleTourAngle * 0.7) * 380;
      this.timeOfDay = 0.78 + Math.sin(this.elapsed * 0.08) * 0.04;
      for (const z of this.world.zombies) {
        if (Math.abs(z.x - this.cameraX) > 1000 || Math.abs(z.y - this.cameraY) > 700) continue;
        z.walkPhase += dt * 3;
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Day/Night cycle (1 day = 240s)
    const prevTime = this.timeOfDay;
    this.timeOfDay = (this.timeOfDay + dt / 240) % 1;
    if (this.timeOfDay < prevTime) {
      this.dayCount += 1;
      this.stats.daysSurvived = this.dayCount;
      this.showToast(`Día ${this.dayCount} — ¡Sigue fortaleciendo el refugio!`);
    }

    if (this.overlay === 'none') {
      this.updatePlayer(dt);
      this.updateObstacles(dt);
      this.updateZombies(dt);
      this.updateSurvivors(dt);
      this.updateProjectiles(dt);
      this.updateBuildingRoofs(dt);
    }

    // Smooth camera follow (slightly offset toward aim when tactical rifle zoom is active)
    const aimOffset = this.player.zoomActive ? 150 : 0;
    const targetCamX = this.player.x + Math.cos(this.player.angle) * aimOffset;
    const targetCamY = this.player.y + Math.sin(this.player.angle) * aimOffset;
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, dt * 10);
    this.cameraY += (targetCamY - this.cameraY) * Math.min(1, dt * 10);

    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 25) {
      this.autoSaveTimer = 0;
      this.saveGame(false);
    }

    if (this.hpBarEl) this.hpBarEl.style.width = `${Math.max(0, Math.min(100, this.player.hp))}%`;
    if (this.hungerBarEl) this.hungerBarEl.style.width = `${Math.max(0, Math.min(100, this.player.hunger))}%`;
    if (this.thirstBarEl) this.thirstBarEl.style.width = `${Math.max(0, Math.min(100, this.player.thirst))}%`;
    if (this.staminaBarEl) this.staminaBarEl.style.width = `${Math.max(0, Math.min(100, this.player.stamina))}%`;

    if (this.overlay === 'none') {
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.25) {
        this.hudSyncTimer = 0;
        const zone = getZoneAt(this.world.zones, this.player.x, this.player.y);
        const hr = Math.floor(this.timeOfDay * 24);
        const key = `${Math.round(this.player.hp)}|${Math.round(this.player.stamina)}|${this.player.exhausted}|${this.player.isCrouching}|${this.player.isSprinting}|${Math.round(this.player.hunger)}|${Math.round(this.player.thirst)}|${Math.round(this.player.stress)}|${this.player.bleeding}|${this.player.sick}|${Math.round(this.player.flashlightBattery)}|${this.player.flashlightOn}|${zone.id}|${zone.zombiesKilled}|${hr}|${this.toastMessage ?? ''}`;
        if (key !== this.lastHudKey) {
          this.lastHudKey = key;
          this.emitHud();
        }
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.lighterLitTimer > 0) p.lighterLitTimer = Math.max(0, p.lighterLitTimer - dt);

    const activeSlot = p.hotbar[p.selectedHotbar];
    const hasFlashlightSelected = activeSlot?.itemId === 'flashlight';

    // Drain battery while flashlight is on & held
    if (p.flashlightOn && hasFlashlightSelected) {
      if (p.flashlightBattery > 0) {
        p.flashlightBattery = Math.max(0, p.flashlightBattery - 1.5 * dt);
        if (p.flashlightBattery <= 0) {
          p.flashlightOn = false;
          this.showToast('¡Linterna sin batería! Usa Pilas AA/AAA para recargar.');
          this.emitHud();
        }
      } else {
        p.flashlightOn = false;
      }
    }

    const hasVirtualMove = Math.hypot(this.virtualMoveX, this.virtualMoveY) > 0.12;
    if (!hasVirtualMove && this.cameraMode === 'third' && this.hasPointerMoved) {
      const aim = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      p.angle = Math.atan2(aim.y - p.y, aim.x - p.x);
    }

    let rawX = this.virtualMoveX;
    let rawY = this.virtualMoveY;
    if (this.keysHeld.has('w') || this.keysHeld.has('arrowup')) rawY -= 1;
    if (this.keysHeld.has('s') || this.keysHeld.has('arrowdown')) rawY += 1;
    if (this.keysHeld.has('a') || this.keysHeld.has('arrowleft')) rawX -= 1;
    if (this.keysHeld.has('d') || this.keysHeld.has('arrowright')) rawX += 1;

    // In first-person mode, WASD uses camera forward vector strictly projected onto the XZ plane
    let mx = rawX;
    let my = rawY;
    if (this.cameraMode === 'first' && Math.hypot(rawX, rawY) > 0.06) {
      const { fx, fz, rx, rz } = this.scene3d.getForwardXZ(p.angle);
      const fwd = -rawY;
      const strafe = rawX;
      mx = fx * fwd + rx * strafe;
      my = fz * fwd + rz * strafe;
    }

    this.currentWaterState = getWaterStateAt(p.x, p.y, this.world.waterBodies, this.world.bridges);
    this.inStealthBush = isInStealthBush(p.x, p.y, this.world.flora);
    const waterSlow = this.currentWaterState === 'shallow' || this.currentWaterState === 'ford' ? 0.56 : 1.0;

    const vMag = Math.hypot(this.virtualMoveX, this.virtualMoveY);
    const moving = Math.hypot(mx, my) > 0.06;

    // Crouch state & real collider height transition (locked crouched while inside a low duct/gate)
    this.inLowPassage = isInsideLowPassage(p.x, p.y, p.radius, this.world.lowPassages, this.world.breakableWalls);
    const wantsCrouch = this.mobileCrouchToggle || this.ctrlHeld || this.inLowPassage;
    p.isCrouching = wantsCrouch;
    const targetCrouchT = wantsCrouch ? 1 : 0;
    p.crouchT += (targetCrouchT - p.crouchT) * Math.min(1, dt * 11);
    p.colliderHeight = PLAYER_STAND_HEIGHT + (PLAYER_CROUCH_HEIGHT - PLAYER_STAND_HEIGHT) * p.crouchT;

    // Sprint (Shift, mobile toggle, or virtual joystick pushed past 0.86 edge)
    const wantsSprint = this.keysHeld.has('shift') || this.mobileSprintToggle || vMag > 0.86;
    const stam = stepStamina(p, dt, wantsSprint && !this.inLowPassage, moving);
    if (stam.becameExhausted) {
      this.sound.play('pant');
      this.showToast('¡Sin aliento! Descansa para recuperar estamina.');
    }

    const paceMult = stam.sprinting ? 1.52 : wantsCrouch ? 0.54 : 1.0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      const speed = (p.sick ? 188 : 215) * waterSlow * paceMult;
      p.vx = mx * speed;
      p.vy = my * speed;
      p.stepDist += speed * dt;
      p.walkPhase = p.stepDist * 0.085;
    } else {
      p.vx = 0;
      p.vy = 0;
    }

    // Subtle footstep audio & sprint noise
    if (moving && p.onGround) {
      this.runStepSoundTimer -= dt;
      if (this.runStepSoundTimer <= 0) {
        if (stam.sprinting) {
          this.runStepSoundTimer = 0.27;
          this.sound.play('step_run');
          this.emitNoise(p.x, p.y, 210, 'run', '#E2E8F0');
        } else if (wantsCrouch) {
          this.runStepSoundTimer = 0.54;
          this.sound.play('step_soft');
        } else {
          this.runStepSoundTimer = 0.4;
        }
      }
    }

    this.moveWithCollisions(p, p.vx * dt, p.vy * dt);
    p.x = Math.max(30, Math.min(WORLD_SIZE - 30, p.x));
    p.y = Math.max(30, Math.min(WORLD_SIZE - 30, p.y));

    // Decay viewmodel action timers & landing bounce impulse
    p.shoveTimer = Math.max(0, (p.shoveTimer ?? 0) - dt);
    p.useAnimTimer = Math.max(0, (p.useAnimTimer ?? 0) - dt);
    p.landBounce = Math.max(0, (p.landBounce ?? 0) - dt * 3.8);

    // Multi-floor jump, stairwell slope, balcony drop, ceiling clamp & gravity verticality
    let wantsJump = false;
    if (this.jumpBuffered > 0) {
      this.jumpBuffered = Math.max(0, this.jumpBuffered - dt);
      if (p.onGround && !this.inLowPassage && !p.isCrouching) {
        wantsJump = true;
        this.jumpBuffered = 0;
      } else if (p.isCrouching && !this.inLowPassage && p.onGround) {
        // Jumping from crouch auto-stands cleanly if not inside a low duct
        this.mobileCrouchToggle = false;
        p.isCrouching = false;
        wantsJump = true;
        this.jumpBuffered = 0;
      }
    }
    const vert = resolveVerticalPhysics(p, dt, this.world.buildings, this.world.platforms, wantsJump);
    if (vert.jumped) {
      this.sound.play('jump');
    } else if (vert.landed) {
      p.landBounce = Math.min(1, vert.impactSpeed * 0.11);
      if (vert.impactSpeed > 6.0) {
        this.sound.play('land_hard');
        this.trauma = Math.min(1, this.trauma + Math.min(0.45, vert.impactSpeed * 0.032));
        this.emitNoise(p.x, p.y, 240, 'run', '#CBD5E1');
      } else if (vert.impactSpeed > 2.2) {
        this.sound.play('land_soft');
      }
    }

    // Stepping loudly over rubble/corpse piles emits subtle glass/debris noise
    if (this.stepNoiseCooldown > 0) this.stepNoiseCooldown = Math.max(0, this.stepNoiseCooldown - dt);
    if (moving && this.stepNoiseCooldown <= 0) {
      for (const obs of this.world.obstacles) {
        if (obs.resolved || (obs.kind !== 'rubble_pile' && obs.kind !== 'corpse_pile')) continue;
        if (Math.abs(obs.x + obs.w * 0.5 - p.x) > 48 || Math.abs(obs.y + obs.h * 0.5 - p.y) > 48) continue;
        if (this.circleRect(p.x, p.y, p.radius, obs.x, obs.y, obs.w, obs.h)) {
          this.stepNoiseCooldown = 1.25;
          this.emitNoise(p.x, p.y, 175, 'glass', '#CBD5E1');
          break;
        }
      }
    }

    // Stress rises in pitch darkness when unlit, cools down near lit campfire / lantern tower
    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const isNight = Math.sin(sunAngle) < -0.15;
    const nearLantern = this.structures.some(
      (s) => s.kind === 'lantern' && s.lit !== false && Math.hypot(s.x + s.w * 0.5 - p.x, s.y + s.h * 0.5 - p.y) < 260
    );
    const hasPersonalLight = (p.flashlightOn && hasFlashlightSelected && p.flashlightBattery > 0) || p.lighterLitTimer > 0 || nearLantern;
    const nearFire = this.isNearLitFire();
    if (nearFire || nearLantern) {
      p.stress = Math.max(0, p.stress - 5.0 * dt);
    } else if (isNight && !hasPersonalLight) {
      p.stress = Math.min(100, p.stress + 2.4 * dt);
    } else {
      p.stress = Math.max(0, p.stress - 0.5 * dt);
    }

    // Dynamic proximity dread, heartbeat double-thump, heavy breathing, creepy zombie groans & distant creaks
    if (this.groanCooldown > 0) this.groanCooldown -= dt;
    if (this.stingerCooldown > 0) this.stingerCooldown -= dt;
    if (this.breathingCooldown > 0) this.breathingCooldown -= dt;
    if (this.ambientCreakCooldown > 0) this.ambientCreakCooldown -= dt;
    let closestZ = Infinity;
    let chasingClose = false;
    for (const z of this.world.zombies) {
      if (z.state === 'ko') continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d < closestZ) closestZ = d;
      if ((z.state === 'chase' || z.state === 'bashing' || z.state === 'windup') && d < 320) {
        chasingClose = true;
      }
    }
    if (closestZ < 290) {
      p.stress = Math.min(100, p.stress + (chasingClose ? 6.5 : 2.2) * dt);
    }
    const dreadIntensity = Math.min(
      1,
      Math.max(
        closestZ < 320 ? ((320 - closestZ) / 280) * (chasingClose ? 1.0 : 0.65) : 0,
        p.stress > 38 ? (p.stress - 38) / 62 : 0,
        p.hp < 35 ? (35 - p.hp) / 35 : 0
      )
    );
    if (dreadIntensity > 0.25) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.sound.play('heartbeat');
        this.heartbeatTimer = Math.max(0.55, 1.45 - dreadIntensity * 0.88);
      }
    }
    if (this.breathingCooldown <= 0 && (chasingClose || closestZ < 260 || p.hp < 40 || p.stress > 68)) {
      this.sound.play('breathing');
      this.breathingCooldown = chasingClose ? 2.4 : 4.6;
    }
    if (this.groanCooldown <= 0 && closestZ < 440 && Math.random() < dt * (chasingClose ? 0.45 : 0.14)) {
      this.sound.play('zombie_groan');
      this.groanCooldown = chasingClose ? 3.8 : 7.5;
    }
    const playerInside = this.world.buildings.some((b) => isInsideBuilding(p.x, p.y, b));
    if (this.ambientCreakCooldown <= 0 && (isNight || playerInside) && Math.random() < dt * 0.22) {
      this.sound.play('ambient_creak');
      this.ambientCreakCooldown = 14 + Math.random() * 14;
    }

    // Active campfire & lantern tower fuel ticks gently
    for (const s of this.structures) {
      if ((s.kind === 'campfire' || s.kind === 'lantern') && s.lit !== false && s.fuelTimer !== undefined) {
        s.fuelTimer = Math.max(0, s.fuelTimer - dt);
        if (s.fuelTimer <= 0) s.lit = false;
      }
    }
    for (const c of this.world.campsites) {
      if (c.fireLit && c.fireFuel > 0) {
        c.fireFuel = Math.max(0, c.fireFuel - dt);
        if (c.fireFuel <= 0) c.fireLit = false;
      }
    }

    // Survival needs + bleeding / sick decay
    stepSurvivalNeeds(p, dt, moving);
    if (p.hp <= 0) {
      p.hp = 0;
      this.phase = 'gameover';
      document.body.dataset.state = 'gameover';
      this.clearInputs();
      this.sound.play('hurt');
      this.emitHud();
      return;
    }

    if (p.hp < 35 || p.bleeding) p.expression = 'scared';
    else if (p.hunger < 25 || p.thirst < 25 || p.sick || p.stress > 70) p.expression = 'tired';
    else p.expression = 'normal';

    const prevZone = getZoneAt(this.world.zones, p.x, p.y);
    const wasDiscovered = prevZone.discovered;
    revealFogAround(this.fogGrid, this.world.zones, p.x, p.y, 680);
    if (!wasDiscovered && prevZone.discovered) {
      this.showToast(`Nueva zona descubierta: ${prevZone.name}`);
      this.emitHud();
    }

    if (!prevZone.blacksmithDiscovered && Math.hypot(p.x - prevZone.smithyX, p.y - prevZone.smithyY) < 420) {
      prevZone.blacksmithDiscovered = true;
      this.showToast(`Herrería descubierta en ${prevZone.name}`);
      this.emitHud();
    }

    for (let i = this.groundLoot.length - 1; i >= 0; i--) {
      const gl = this.groundLoot[i];
      if (Math.hypot(gl.x - p.x, gl.y - p.y) < 24) {
        const res = addItemToInventory(p, gl.itemId, gl.count);
        if (res.equippedBackpack) {
          this.sound.play('blueprint');
          this.showToast('¡Encontraste una Mochila! Pulsa I o Tab para abrirla.');
          this.groundLoot.splice(i, 1);
          this.emitHud();
        } else if (res.added > 0) {
          this.sound.play('pickup');
          this.spawnText(gl.x, gl.y - 10, `+${res.added} ${ITEM_DEFS[gl.itemId].name}`, '#FDE047');
          gl.count -= res.added;
          if (gl.count <= 0) this.groundLoot.splice(i, 1);
          this.emitHud();
        }
      }
    }

    if (p.attackTimer > 0) {
      p.attackTimer -= dt;
    }
    if (this.attackBuffered > 0) {
      this.attackBuffered -= dt;
      if (p.attackTimer <= 0) {
        this.attackBuffered = 0;
        this.performPrimaryAction();
      }
    }
  }

  private updateObstacles(dt: number): void {
    const p = this.player;
    for (let i = this.world.obstacles.length - 1; i >= 0; i--) {
      const o = this.world.obstacles[i];
      if (o.resolved) continue;

      if (o.kind === 'fire_patch') {
        if (o.life !== undefined) {
          o.life -= dt;
          if (o.life <= 0) {
            o.resolved = true;
            this.world.obstacles.splice(i, 1);
            continue;
          }
        }
        const cx = o.x + o.w * 0.5;
        const cy = o.y + o.h * 0.5;
        for (const z of this.world.zombies) {
          if (z.state === 'ko') continue;
          if (Math.hypot(z.x - cx, z.y - cy) < 42) {
            z.hp -= 16 * dt;
            z.hitFlash = 0.08;
            if (z.hp <= 0) this.damageZombie(z, 10, 0, 0);
          }
        }
      }

      if (o.kind === 'electric_trap' && o.armed) {
        const cx = o.x + o.w * 0.5;
        const cy = o.y + o.h * 0.5;
        if (Math.hypot(p.x - cx, p.y - cy) < 26) {
          o.armed = false;
          o.resolved = true;
          o.discovered = true;
          p.hp = Math.max(0, p.hp - 16);
          p.hitFlash = 0.2;
          this.sound.play('zap');
          this.spawnParticles(cx, cy, '#38BDF8', 14);
          this.spawnText(p.x, p.y - 26, '-16 HP ¡Trampa eléctrica!', '#38BDF8');
          this.emitHud();
        }
      }
    }
  }

  private emitNoise(x: number, y: number, radius: number, type: NoiseType = 'tool', color = '#FBBF24'): void {
    const maxLife = type === 'alarm' ? 1.45 : type === 'phone' ? 1.3 : type === 'rifle' || type === 'gun' ? 1.05 : 0.85;
    this.soundWaves.push({
      x,
      y,
      radius: 14,
      maxRadius: radius,
      life: maxLife,
      maxLife,
      color,
      type,
    });
    for (const z of this.world.zombies) {
      if (z.state === 'ko') continue;
      const distToPlayer = Math.hypot(z.x - this.player.x, z.y - this.player.y);
      // Very close melee combat overrides distant noise distraction
      if ((type === 'phone' || type === 'alarm') && z.state === 'chase' && distToPlayer < 95) {
        continue;
      }
      applyNoiseToZombie(z, x, y, radius, type);
    }
  }

  private registerNoiseBeacon(
    x: number,
    y: number,
    radius: number,
    type: 'phone' | 'alarm',
    color: string,
    pulseInterval: number,
    pulsesLeft: number
  ): void {
    this.activeBeacons.push({
      x,
      y,
      radius,
      type,
      color,
      pulseTimer: pulseInterval,
      pulseInterval,
      pulsesLeft,
    });
  }

  private updateActiveBeacons(dt: number): void {
    if (this.phase !== 'playing' || this.overlay !== 'none') return;
    for (let i = this.activeBeacons.length - 1; i >= 0; i--) {
      const b = this.activeBeacons[i];
      b.pulseTimer -= dt;
      if (b.pulseTimer <= 0) {
        b.pulseTimer = b.pulseInterval;
        b.pulsesLeft -= 1;
        if (b.type === 'phone') {
          this.sound.play('ring');
          this.spawnText(b.x, b.y - 24, '♪ RIIIING!', '#38BDF8');
        } else if (b.type === 'alarm') {
          this.sound.play('alarm');
        }
        this.emitNoise(b.x, b.y, b.radius, b.type, b.type === 'alarm' ? '#991B1B' : b.color);
        if (b.pulsesLeft <= 0) {
          this.activeBeacons.splice(i, 1);
        }
      }
    }
  }

  private findTargetAhead<T>(items: T[], getPos: (item: T) => { x: number; y: number }, maxDist = 82): T | null {
    const p = this.player;
    const tx = p.x + Math.cos(p.angle) * 44;
    const ty = p.y + Math.sin(p.angle) * 44;
    let best: T | null = null;
    let bestD = maxDist;
    for (const it of items) {
      const pos = getPos(it);
      const d = Math.hypot(pos.x - tx, pos.y - ty);
      const dp = Math.hypot(pos.x - p.x, pos.y - p.y);
      if (dp <= maxDist + 16 && d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  private grantMaterial(itemId: ItemId, count: number, x = this.player.x, y = this.player.y - 22): void {
    const res = addItemToInventory(this.player, itemId, count);
    if (res.added > 0) {
      this.spawnText(x, y, `+${res.added} ${ITEM_DEFS[itemId].name}`, '#FDE047');
    } else {
      this.dropLoot(x, y + 14, itemId, count);
    }
  }

  private drainActiveToolDurability(amount = 1): void {
    const slot = this.player.hotbar[this.player.selectedHotbar];
    if (!slot) return;
    const def = ITEM_DEFS[slot.itemId];
    if (def.category !== 'tool' && def.category !== 'weapon') return;
    if (def.id === 'flashlight' || def.id === 'whistle' || def.id === 'matches') return;
    const prev = slot.durability ?? slot.maxDurability ?? 1;
    const res = damageSlotDurability(slot, amount);
    if (res.broken && prev > 0) {
      this.sound.play('tool_break');
      this.spawnText(this.player.x, this.player.y - 32, '¡Rota!', '#EF4444');
      this.showToast(`¡${def.name} se rompió! Repárala en tu Mochila con Chatarra.`);
      this.emitHud();
    }
  }

  private performPrimaryAction(): void {
    const p = this.player;
    const slot = p.hotbar[p.selectedHotbar];
    const def = slot ? ITEM_DEFS[slot.itemId] : null;

    // 0. Check broken tool/weapon durability (never block bare hands)
    if (slot && def && (def.category === 'tool' || def.category === 'weapon')) {
      ensureSlotDurability(slot);
      if (slot.maxDurability && (slot.durability ?? 0) <= 0) {
        this.sound.play('ui');
        this.showToast(`¡${def.name} rota! Ábrela en Mochila [I] para repararla.`);
        this.emitHud();
        return;
      }
    }

    // 1. Structure placement (all 12 structure types)
    if (def && def.category === 'structure' && def.structureType) {
      const pv = this.getBuildPreview();
      if (pv.valid) {
        const dims: Record<PlayerStructure['kind'], { w: number; h: number; hp: number }> = {
          fence: { w: 72, h: 20, hp: 130 },
          wall: { w: 72, h: 24, hp: 260 },
          brick_wall: { w: 76, h: 26, hp: 460 },
          wood_door: { w: 64, h: 20, hp: 160 },
          metal_gate: { w: 76, h: 22, hp: 420 },
          wire_fence: { w: 76, h: 16, hp: 200 },
          roof: { w: 140, h: 140, hp: 220 },
          campfire: { w: 42, h: 42, hp: 100 },
          barbed: { w: 72, h: 24, hp: 170 },
          trench: { w: 76, h: 34, hp: 220 },
          chest: { w: 44, h: 34, hp: 160 },
          lantern: { w: 28, h: 28, hp: 110 },
        };
        const cfg = dims[pv.kind];
        this.structures.push({
          id: this.nextId('str'),
          kind: pv.kind,
          x: pv.x - cfg.w * 0.5,
          y: pv.y - cfg.h * 0.5,
          w: cfg.w,
          h: cfg.h,
          hp: cfg.hp,
          maxHp: cfg.hp,
          lit: pv.kind === 'campfire' || pv.kind === 'lantern' ? true : undefined,
          fuelTimer: pv.kind === 'campfire' ? 140 : pv.kind === 'lantern' ? 220 : undefined,
          isOpen: pv.kind === 'wood_door' || pv.kind === 'metal_gate' ? false : undefined,
          roofAlpha: pv.kind === 'roof' ? 1.0 : undefined,
        });
        if (pv.kind === 'campfire' || pv.kind === 'chest') {
          this.baseX = pv.x;
          this.baseY = pv.y;
          for (const s of this.world.survivors) {
            if (s.recruited) {
              s.homeX = this.baseX;
              s.homeY = this.baseY;
            }
          }
        }
        slot!.count -= 1;
        if (slot!.count <= 0) p.hotbar[p.selectedHotbar] = null;
        this.sound.play('build');
        this.spawnParticles(pv.x, pv.y, '#FBBF24', 10);
        this.emitHud();
      } else {
        this.showToast('No puedes construir aquí (obstáculo o agua).');
      }
      return;
    }

    // 2. Consumables (food, drink, medical) + usable items in hotbar (batteries, cloth_scraps, needle_thread, ethyl_alcohol)
    if (
      def &&
      (def.category === 'food' ||
        def.category === 'drink' ||
        def.category === 'medical' ||
        def.id === 'batteries' ||
        def.id === 'cloth_scraps' ||
        def.id === 'needle_thread' ||
        def.id === 'ethyl_alcohol')
    ) {
      this.useSlotItem('hotbar', p.selectedHotbar);
      return;
    }

    // 3. Throwable Phone
    if (def && def.id === 'phone' && slot) {
      slot.count -= 1;
      if (slot.count <= 0) p.hotbar[p.selectedHotbar] = null;
      p.attackDuration = 0.32;
      p.attackTimer = 0.32;
      const aim = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      const rawDist = Math.hypot(aim.x - p.x, aim.y - p.y);
      const throwDist = Math.max(110, Math.min(340, rawDist > 20 ? rawDist : 230));
      const speed = 460;
      const flightTime = throwDist / speed;
      this.projectiles.push({
        id: this.nextId('phone'),
        x: p.x + Math.cos(p.angle) * 20,
        y: p.y + Math.sin(p.angle) * 20,
        vx: Math.cos(p.angle) * speed,
        vy: Math.sin(p.angle) * speed,
        damage: 12,
        life: flightTime,
        maxLife: flightTime,
        kind: 'phone',
        fromPlayer: true,
        rot: 0,
      });
      this.sound.play('punch');
      this.emitHud();
      return;
    }

    // 4. Throwable Molotov
    if (def && def.id === 'molotov' && slot) {
      slot.count -= 1;
      if (slot.count <= 0) p.hotbar[p.selectedHotbar] = null;
      p.attackDuration = 0.35;
      p.attackTimer = 0.35;
      const aim = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      const throwDist = Math.max(110, Math.min(320, Math.hypot(aim.x - p.x, aim.y - p.y) || 220));
      const speed = 440;
      this.projectiles.push({
        id: this.nextId('mol'),
        x: p.x + Math.cos(p.angle) * 20,
        y: p.y + Math.sin(p.angle) * 20,
        vx: Math.cos(p.angle) * speed,
        vy: Math.sin(p.angle) * speed,
        damage: 55,
        life: throwDist / speed,
        maxLife: throwDist / speed,
        kind: 'molotov',
        fromPlayer: true,
        rot: 0,
      });
      this.sound.play('fire');
      this.emitHud();
      return;
    }

    // 5. 5-Mode Dispatch for all 25 Tools & Weapons
    if (def && TOOL_MODES[def.id]) {
      const mode = TOOL_MODES[def.id]![p.toolModeIdx] ?? TOOL_MODES[def.id]![0];
      const handled = this.executeToolOrWeaponMode(def.id, mode.id);
      if (handled) {
        this.emitHud();
        return;
      }
    }

    // 6. Standard fallback Melee / Fist swing
    this.performMeleeSwing(def?.damage ?? 15, def?.range ?? 48, def?.cooldown ?? 0.32, def?.treeBonus ?? 1.0);
  }

  private performShove(): boolean {
    const p = this.player;
    const target = this.world.zombies.find(
      (z) => z.state !== 'ko' && Math.hypot(z.x - p.x, z.y - p.y) <= z.radius + p.radius + 54
    );
    if (!target) return false;
    if (!spendStamina(p, SHOVE_STAMINA_COST)) {
      this.sound.play('pant');
      this.showToast('Sin estamina para empujar.');
      return true;
    }
    const ang = Math.atan2(target.y - p.y, target.x - p.x);
    p.angle = ang;
    p.shoveTimer = 0.28;
    p.attackDuration = 0.28;
    p.attackTimer = 0.28;
    this.sound.play('shove');
    this.moveWithCollisions(target, Math.cos(ang) * 56, Math.sin(ang) * 56);
    target.state = 'recover';
    target.stateTimer = 1.05;
    target.hitFlash = 0.14;
    this.spawnParticles(target.x, target.y, '#9CA3AF', 6);
    this.spawnText(target.x, target.y - 24, '¡Empujado!', '#CBD5E1');
    this.trauma = Math.min(1, this.trauma + 0.12);
    return true;
  }

  private performMeleeSwing(dmg: number, range: number, cd: number, treeBonus = 1.0, kb = 2, stunSec = 0): void {
    const p = this.player;
    const activeId = p.hotbar[p.selectedHotbar]?.itemId;
    const isHeavyTool =
      activeId === 'sledgehammer' ||
      activeId === 'axe' ||
      activeId === 'reinforced_axe' ||
      activeId === 'pickaxe' ||
      activeId === 'hammer';
    if (isHeavyTool && !spendStamina(p, activeId === 'sledgehammer' ? HEAVY_SWING_STAMINA_COST : Math.round(HEAVY_SWING_STAMINA_COST * 0.6))) {
      this.sound.play('pant');
      this.showToast('¡Sin estamina para un golpe pesado!');
      return;
    }

    p.attackDuration = cd;
    p.attackTimer = cd;
    this.sound.play('punch');

    const wallDmg =
      activeId === 'sledgehammer'
        ? 60
        : activeId === 'pickaxe' || activeId === 'hammer'
          ? 32
          : activeId === 'crowbar' || activeId === 'axe' || activeId === 'reinforced_axe'
            ? 18
            : 0;

    const applyBreakableWallHit = (bw: BreakableWall, hitPx: number, hitPy: number) => {
      if (bw.broken) return;
      const cx = bw.x + bw.w * 0.5;
      const cy = bw.y + bw.h * 0.5;
      if (wallDmg <= 0) {
        this.sound.play('wall_hit');
        this.trauma = Math.min(1, this.trauma + 0.08);
        this.spawnParticles(hitPx, hitPy, '#94867A', 5);
        this.showToast('Necesitas un Mazo, Pico o Martillo para derribar esta pared.');
        return;
      }
      const res = damageBreakableWall(bw, wallDmg);
      hitSomething = true;
      if (res.broke) {
        this.sound.play('wall_break');
        this.trauma = Math.min(1, this.trauma + 0.55);
        this.spawnParticles(hitPx, hitPy, '#94867A', 22);
        this.emitNoise(cx, cy, 480, 'demolition', '#F59E0B');
        this.dropLoot(cx, cy, 'bricks', 2 + Math.floor(Math.random() * 2));
        // Remove full-opening broken walls straight from collision array; keep low_crouch lintel entry as broken
        if (bw.openingType === 'full') {
          this.world.breakableWalls = this.world.breakableWalls.filter((w) => w.id !== bw.id);
        }
        this.spawnText(
          cx,
          cy - 22,
          bw.openingType === 'low_crouch' ? '¡Hueco abierto! (Agáchate)' : '¡Pared derribada!',
          '#FDE047'
        );
        this.showToast(
          bw.openingType === 'low_crouch'
            ? 'Hueco bajo abierto — usa C/Ctrl para cruzar agachado.'
            : '¡Muro demolido! El ruido atrajo zombies cercanos.'
        );
        this.emitHud();
      } else {
        this.sound.play('wall_hit');
        this.trauma = Math.min(1, this.trauma + 0.28);
        this.spawnParticles(hitPx, hitPy, '#A89B8E', 12);
        this.emitNoise(cx, cy, 360, 'demolition', '#D97706');
        this.spawnText(cx, cy - 18, `-${wallDmg} (${Math.ceil((res.remainingHp / bw.maxHp) * 100)}%)`, '#FDBA74');
      }
    };

    const hitX = p.x + Math.cos(p.angle) * (range * 0.65);
    const hitY = p.y + Math.sin(p.angle) * (range * 0.65);
    let hitSomething = false;

    // First-person exact center-screen 3D Raycaster (reach 3.2m for sledgehammer)
    if (this.cameraMode === 'first') {
      const reachM = activeId === 'sledgehammer' ? 3.2 : Math.max(2.6, range * 0.04);
      const centerHit = this.scene3d.raycastCenter(reachM);
      if (centerHit) {
        const hx = centerHit.point.x / 0.04;
        const hy = centerHit.point.z / 0.04;
        if (centerHit.kind === 'breakable_wall') {
          const bw = this.world.breakableWalls.find((w) => w.id === centerHit.id && !w.broken);
          if (bw) applyBreakableWallHit(bw, hx, hy);
        } else if (centerHit.kind === 'zombie') {
          const z = this.world.zombies.find((zz) => zz.id === centerHit.id && zz.state !== 'ko');
          if (z) {
            const heavyKb = activeId === 'sledgehammer' ? Math.max(kb, 34) : kb;
            this.damageZombie(z, dmg, p.angle, heavyKb);
            this.spawnParticles(hx, hy, '#7F1D1D', activeId === 'sledgehammer' ? 14 : 7);
            if (stunSec > 0 && z.hp > 0) {
              z.state = 'recover';
              z.stateTimer = stunSec;
              this.spawnText(z.x, z.y - 34, '¡Aturdido!', '#FACC15');
            }
            hitSomething = true;
          }
        } else if (centerHit.kind === 'door') {
          const b = this.world.buildings.find((bb) => bb.id === centerHit.buildingId);
          const door = b?.doors.find((dd) => dd.id === centerHit.id && !dd.open && !dd.broken);
          if (door) {
            door.maxHp = getDoorMaxHp(door);
            const curHp = door.hp ?? door.maxHp;
            const dDmg = activeId === 'sledgehammer' ? 999 : Math.max(12, dmg);
            door.hp = Math.max(0, curHp - dDmg);
            hitSomething = true;
            this.spawnParticles(hx, hy, '#92400E', activeId === 'sledgehammer' ? 16 : 8);
            if (door.hp <= 0) {
              door.locked = false;
              door.welded = false;
              door.open = true;
              door.broken = true;
              this.sound.play('wall_break');
              this.emitNoise(hx, hy, 460, 'demolition', '#F59E0B');
              this.trauma = Math.min(1, this.trauma + 0.45);
              this.showToast(activeId === 'sledgehammer' ? '¡Puerta destrozada con el Mazo!' : '¡Puerta abierta a la fuerza!');
            } else {
              this.sound.play('wall_hit');
              this.emitNoise(hx, hy, 280, 'demolition', '#D97706');
              this.trauma = Math.min(1, this.trauma + 0.2);
            }
          }
        } else if (centerHit.kind === 'prop') {
          const prop = this.world.props.find((pr) => pr.id === centerHit.id && !pr.depleted && pr.kind !== 'streetlight');
          if (prop) {
            const mult = prop.kind === 'tree' || prop.kind === 'pine' ? treeBonus : 1.0;
            prop.hp -= dmg * mult;
            prop.hitFlash = 0.12;
            this.sound.play(activeId === 'sledgehammer' ? 'wall_hit' : 'hit');
            this.spawnParticles(hx, hy, prop.kind === 'scrap_car' ? '#94A3B8' : '#854D0E', 10);
            hitSomething = true;
            if (prop.hp <= 0) {
              prop.depleted = true;
              if (prop.kind === 'tree' || prop.kind === 'pine') {
                this.dropLoot(prop.x, prop.y, 'wood_logs', 4 + Math.floor(Math.random() * 4));
              } else if (prop.kind === 'scrap_car') {
                this.dropLoot(prop.x, prop.y, 'scrap', 2 + Math.floor(Math.random() * 2));
                if (Math.random() < 0.28) this.dropLoot(prop.x + 12, prop.y, 'rope', 1);
              } else if (prop.kind === 'crate') {
                this.dropLoot(prop.x - 10, prop.y, 'wood_planks', 1 + (Math.random() < 0.4 ? 1 : 0));
                const r = Math.random();
                if (r < 0.12) this.dropLoot(prop.x, prop.y, 'canned_beans', 1);
                else if (r < 0.20) this.dropLoot(prop.x, prop.y, 'water_bottle', 1);
                else if (r < 0.35) this.dropLoot(prop.x, prop.y, 'nails', 2);
              }
            }
          }
        }
      }

      if (hitSomething) {
        this.trauma = Math.min(1, this.trauma + 0.15);
        this.drainActiveToolDurability(activeId === 'sledgehammer' ? 2 : 1);
      }
      return;
    }

    for (const z of this.world.zombies) {
      if (z.state === 'ko') continue;
      if (Math.hypot(z.x - hitX, z.y - hitY) <= z.radius + range * 0.55) {
        if (this.hasWorldLineOfSight(p.x, p.y, z.x, z.y)) {
          this.damageZombie(z, dmg, p.angle, kb);
          if (stunSec > 0 && z.hp > 0) {
            z.state = 'recover';
            z.stateTimer = stunSec;
            this.spawnText(z.x, z.y - 34, '¡Aturdido!', '#FACC15');
          }
          hitSomething = true;
        }
      }
    }

    // Check BreakableWall demolition hits (3rd-person fallback)
    if (wallDmg > 0) {
      for (const bw of this.world.breakableWalls) {
        if (bw.broken) continue;
        if (this.circleRect(hitX, hitY, range * 0.55, bw.x, bw.y, bw.w, bw.h)) {
          applyBreakableWallHit(bw, bw.x + bw.w * 0.5, bw.y + bw.h * 0.5);
          break;
        }
      }
    }

    for (const prop of this.world.props) {
      if (prop.depleted || prop.kind === 'streetlight') continue;
      if (Math.hypot(prop.x - hitX, prop.y - hitY) <= prop.radius + range * 0.5) {
        const mult = prop.kind === 'tree' || prop.kind === 'pine' ? treeBonus : 1.0;
        prop.hp -= dmg * mult;
        prop.hitFlash = 0.12;
        this.sound.play('hit');
        this.spawnParticles(prop.x, prop.y, prop.kind === 'scrap_car' ? '#94A3B8' : '#854D0E', 7);
        hitSomething = true;
        if (prop.hp <= 0) {
          prop.depleted = true;
          if (prop.kind === 'tree' || prop.kind === 'pine') {
            this.dropLoot(prop.x, prop.y, 'wood_logs', 4 + Math.floor(Math.random() * 4));
          } else if (prop.kind === 'scrap_car') {
            this.dropLoot(prop.x, prop.y, 'scrap', 2 + Math.floor(Math.random() * 2));
            if (Math.random() < 0.28) this.dropLoot(prop.x + 12, prop.y, 'rope', 1);
          } else if (prop.kind === 'crate') {
            this.dropLoot(prop.x - 10, prop.y, 'wood_planks', 1 + (Math.random() < 0.4 ? 1 : 0));
            const r = Math.random();
            if (r < 0.12) this.dropLoot(prop.x, prop.y, 'canned_beans', 1);
            else if (r < 0.20) this.dropLoot(prop.x, prop.y, 'water_bottle', 1);
            else if (r < 0.35) this.dropLoot(prop.x, prop.y, 'nails', 2);
          }
        }
        break;
      }
    }

    if (hitSomething) {
      this.trauma = Math.min(1, this.trauma + 0.15);
      this.drainActiveToolDurability(activeId === 'sledgehammer' ? 2 : 1);
    }
  }

  private fireRangedWeapon(weaponId: 'pistol' | 'rifle' | 'crossbow', dmgMult = 1, piercing = false, distract = false): void {
    const p = this.player;
    const def = ITEM_DEFS[weaponId];
    const ammoType = def.ammoType!;
    if (countItem(p, ammoType) <= 0) {
      this.showToast(`Sin ${ITEM_DEFS[ammoType].name}.`);
      return;
    }
    consumeItem(p, ammoType, 1);
    p.attackDuration = def.cooldown ?? 0.35;
    p.attackTimer = p.attackDuration;

    const speed = weaponId === 'rifle' ? 980 : weaponId === 'pistol' ? 780 : 650;
    const vx = Math.cos(p.angle) * speed;
    const vy = Math.sin(p.angle) * speed;
    const flightLife = (def.range ?? 600) / speed;
    this.projectiles.push({
      id: this.nextId('proj'),
      x: p.x + Math.cos(p.angle) * 24,
      y: p.y + Math.sin(p.angle) * 24,
      vx,
      vy,
      damage: Math.round((def.damage ?? 60) * dmgMult),
      life: flightLife,
      maxLife: flightLife,
      kind: weaponId === 'rifle' ? 'rifle_bullet' : weaponId === 'pistol' ? 'bullet' : 'arrow',
      fromPlayer: true,
      piercing,
    });

    this.sound.play(weaponId === 'crossbow' ? 'bow' : 'gun');
    this.trauma = Math.min(1, this.trauma + (weaponId === 'crossbow' ? 0.14 : 0.28));
    this.spawnParticles(p.x + Math.cos(p.angle) * 26, p.y + Math.sin(p.angle) * 26, '#FDE047', 6);

    if (def.noiseRadius && def.noiseRadius > 140) {
      this.emitNoise(p.x, p.y, def.noiseRadius, weaponId === 'rifle' ? 'rifle' : 'gun', '#F87171');
    } else if (distract) {
      const lx = p.x + Math.cos(p.angle) * 260;
      const ly = p.y + Math.sin(p.angle) * 260;
      this.emitNoise(lx, ly, 260, 'tool', '#38BDF8');
    } else if (weaponId === 'crossbow') {
      this.emitNoise(p.x, p.y, 95, 'stealth', '#94A3B8');
    }
    this.drainActiveToolDurability(1);
  }

  private resolveObstacle(obs: WorldObstacle, rewardItem?: ItemId, rewardCount = 1, label?: string): void {
    obs.resolved = true;
    obs.solid = false;
    obs.discovered = true;
    this.sound.play('hit');
    this.spawnParticles(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, '#FACC15', 10);
    if (rewardItem) {
      this.grantMaterial(rewardItem, rewardCount, obs.x + obs.w * 0.5, obs.y);
    }
    if (label) {
      this.showToast(label);
    }
  }

  private executeToolOrWeaponMode(itemId: ItemId, modeId: string): boolean {
    const p = this.player;
    p.attackDuration = 0.34;
    p.attackTimer = 0.34;

    const nearDoor = this.findTargetAhead(
      this.world.buildings.flatMap((b) => b.doors),
      (d) => ({ x: d.x + d.w * 0.5, y: d.y + d.h * 0.5 }),
      78
    );
    const nearCar = this.findTargetAhead(
      this.world.props.filter((pr) => !pr.depleted && pr.kind === 'scrap_car'),
      (c) => ({ x: c.x, y: c.y }),
      82
    );
    const nearObs = this.findTargetAhead(
      this.world.obstacles.filter((o) => !o.resolved),
      (o) => ({ x: o.x + o.w * 0.5, y: o.y + o.h * 0.5 }),
      84
    );
    const nearFurn = this.findTargetAhead(
      this.world.buildings.flatMap((b) => b.furniture.filter((f) => !f.disassembled && f.kind !== 'forge' && f.kind !== 'anvil' && f.kind !== 'blueprint_table')),
      (f) => ({ x: f.x + f.w * 0.5, y: f.y + f.h * 0.5 }),
      74
    );
    const nearStruct = this.findTargetAhead(
      this.structures,
      (s) => ({ x: s.x + s.w * 0.5, y: s.y + s.h * 0.5 }),
      88
    );

    // ---- FLASHLIGHT ----
    if (itemId === 'flashlight') {
      if (modeId === 'beam') {
        if (!p.flashlightOn && p.flashlightBattery <= 0 && countItem(p, 'batteries') > 0) {
          consumeItem(p, 'batteries', 1);
          p.flashlightBattery = 50;
        }
        if (p.flashlightBattery <= 0) {
          this.showToast('Sin batería en la linterna: busca Pilas AA/AAA.');
          return true;
        }
        p.flashlightOn = !p.flashlightOn;
        this.sound.play('ui');
        this.showToast(p.flashlightOn ? 'Linterna encendida' : 'Linterna apagada');
        return true;
      }
      if (modeId === 'strobe') {
        if (p.flashlightBattery <= 2) {
          this.showToast('Batería insuficiente para destello estrobo.');
          return true;
        }
        p.flashlightBattery = Math.max(0, p.flashlightBattery - 6);
        this.strobeFlashTimer = 0.25;
        this.sound.play('zap');
        let stunned = 0;
        for (const z of this.world.zombies) {
          if (z.state === 'ko') continue;
          const d = Math.hypot(z.x - p.x, z.y - p.y);
          if (d < 220) {
            z.state = 'recover';
            z.stateTimer = 2.2;
            stunned++;
          }
        }
        this.showToast(stunned > 0 ? `¡Estrobo cegó a ${stunned} zombie(s)!` : 'Destello estrobo lanzado');
        return true;
      }
      if (modeId === 'bash') {
        this.performMeleeSwing(15, 48, 0.35, 1.0, 3, 0.5);
        return true;
      }
      if (modeId === 'signal') {
        this.strobeFlashTimer = 0.18;
        this.sound.play('ui');
        let pinged = 0;
        for (const s of this.world.survivors) {
          if (!s.recruited && Math.hypot(s.x - p.x, s.y - p.y) < 950) {
            s.replyTimer = 4.5;
            pinged++;
          }
        }
        this.showToast(pinged > 0 ? `Señal detectada: ${pinged} superviviente(s) cercanos respondieron.` : 'Señal luminosa enviada (sin respuesta cercana).');
        return true;
      }
      if (modeId === 'inspect') {
        let found = 0;
        for (const o of this.world.obstacles) {
          if (!o.discovered && Math.hypot(o.x - p.x, o.y - p.y) < 320) {
            o.discovered = true;
            found++;
            this.spawnText(o.x + o.w * 0.5, o.y - 12, '¡Detectado!', '#38BDF8');
          }
        }
        this.showToast(found > 0 ? `Inspección reveló ${found} punto(s) oculto(s).` : 'Inspección: área despejada.');
        return true;
      }
    }

    // ---- AXE / REINFORCED AXE ----
    if (itemId === 'axe' || itemId === 'reinforced_axe') {
      const bonus = itemId === 'reinforced_axe' ? 4.0 : 3.0;
      const dmg = itemId === 'reinforced_axe' ? 68 : 45;
      if (modeId === 'chop') {
        this.performMeleeSwing(dmg, 70, 0.44, bonus, 3);
        return true;
      }
      if (modeId === 'breach') {
        if (nearDoor && !nearDoor.open && !nearDoor.broken) {
          nearDoor.locked = false;
          nearDoor.welded = false;
          nearDoor.open = true;
          nearDoor.broken = true;
          nearDoor.hp = 0;
          nearDoor.maxHp = getDoorMaxHp(nearDoor);
          this.spawnParticles(nearDoor.x + nearDoor.w * 0.5, nearDoor.y + nearDoor.h * 0.5, '#92400E', 14);
          this.emitNoise(p.x, p.y, 440, 'door_break', '#F59E0B');
          this.sound.play('door_break');
          this.showToast('¡Puerta derribada a hachazos!');
          return true;
        }
        if (nearObs && (nearObs.kind === 'padlock_gate' || nearObs.kind === 'rubble_pile' || nearObs.kind === 'cardboard_box')) {
          this.emitNoise(p.x, p.y, 420, 'door_break', '#F59E0B');
          this.resolveObstacle(nearObs, 'wood_planks', 3, '¡Obstáculo destrozado!');
          return true;
        }
      }
      if (modeId === 'heavy') {
        this.performMeleeSwing(dmg * 1.25, 74, 0.52, bonus, 5, 0.4);
        return true;
      }
      if (modeId === 'dismantle') {
        if (nearFurn) {
          nearFurn.disassembled = true;
          nearFurn.looted = true;
          this.sound.play('hit');
          this.grantMaterial('wood_planks', 3, nearFurn.x, nearFurn.y);
          this.grantMaterial('nails', 3, nearFurn.x + 12, nearFurn.y + 10);
          this.showToast('Mueble desarmado en Tablones y Clavos');
          return true;
        }
      }
      if (modeId === 'clear') {
        if (nearObs && (nearObs.kind === 'bush_pile' || nearObs.kind === 'rubble_pile' || nearObs.kind === 'cardboard_box')) {
          this.resolveObstacle(nearObs, 'wood_logs', 2, 'Maleza / escombro despejado');
          return true;
        }
      }
      this.performMeleeSwing(dmg, 70, 0.45, bonus, 3);
      return true;
    }

    // ---- POCKET KNIFE / SWISS KNIFE ----
    if (itemId === 'pocket_knife' || itemId === 'swiss_knife') {
      if (modeId === 'open_can') {
        const cans: ItemId[] = ['canned_beans', 'canned_tuna', 'canned_soup', 'canned_peaches', 'canned_meat', 'canned_peas', 'canned_corn'];
        const foundCan = cans.find((c) => countItem(p, c) > 0);
        if (foundCan) {
          const res = consumePlayerItem(p, foundCan);
          this.sound.play('pickup');
          this.showToast(`Lata abierta y consumida: ${res.msg}`);
          this.spawnText(p.x, p.y - 24, res.msg, '#4ADE80');
        } else {
          this.showToast('No llevas latas cerradas en tu mochila.');
        }
        return true;
      }
      if (modeId === 'pick_lock') {
        if (nearDoor && nearDoor.locked) {
          nearDoor.locked = false;
          nearDoor.open = true;
          this.sound.play('door');
          this.showToast('Cerradura forzada en silencio.');
          return true;
        }
        if (nearCar && !nearCar.doorForced) {
          nearCar.doorForced = true;
          this.sound.play('door');
          this.grantMaterial('coins', 3, nearCar.x, nearCar.y);
          this.grantMaterial('canned_beans', 1, nearCar.x + 12, nearCar.y);
          this.showToast('Auto abierto en silencio con la navaja.');
          return true;
        }
      }
      if (modeId === 'unscrew') {
        if (nearObs && (nearObs.kind === 'cardboard_box' || nearObs.kind === 'fuse_box' || nearObs.kind === 'broken_radio')) {
          this.resolveObstacle(nearObs, itemId === 'swiss_knife' ? 'electronics' : 'cloth_scraps', 2, 'Caja / panel abierto.');
          return true;
        }
      }
      if (modeId === 'cut_rope') {
        if (nearObs && (nearObs.kind === 'wire_mesh' || nearObs.kind === 'bush_pile')) {
          this.resolveObstacle(nearObs, 'rope', 2, 'Malla / cuerda cortada.');
          return true;
        }
        if (countItem(p, 'cloth_scraps') >= 2) {
          consumeItem(p, 'cloth_scraps', 2);
          this.grantMaterial('bandage', 1);
          return true;
        }
      }
      if (modeId === 'stealth' || modeId === 'whittle') {
        if (modeId === 'whittle' && countItem(p, 'wood_logs') >= 1) {
          consumeItem(p, 'wood_logs', 1);
          this.grantMaterial('wooden_shafts', 4);
          this.showToast('Tallaste 4 Varas rectas desde Troncos');
          return true;
        }
        this.performMeleeSwing(itemId === 'swiss_knife' ? 32 : 26, 56, 0.26, 1.3);
        return true;
      }
      this.performMeleeSwing(26, 54, 0.28);
      return true;
    }

    // ---- HAMMER ----
    if (itemId === 'hammer') {
      if (modeId === 'build') {
        if (countItem(p, 'wood_planks') >= 3 && countItem(p, 'nails') >= 2) {
          consumeItem(p, 'wood_planks', 3);
          consumeItem(p, 'nails', 2);
          this.grantMaterial('wood_fence', 1);
          this.sound.play('build');
          this.showToast('Valla armada al instante con Martillo.');
        } else {
          this.showToast('Necesitas 3 Tablones y 2 Clavos para armar una valla.');
        }
        return true;
      }
      if (modeId === 'repair') {
        if (nearDoor) {
          const maxHp = getDoorMaxHp(nearDoor);
          const curHp = nearDoor.broken ? 0 : (nearDoor.hp ?? maxHp);
          if (nearDoor.broken || curHp < maxHp) {
            if (countItem(p, 'wood_planks') >= 2 && countItem(p, 'nails') >= 2) {
              consumeItem(p, 'wood_planks', 2);
              consumeItem(p, 'nails', 2);
              nearDoor.maxHp = maxHp;
              nearDoor.hp = maxHp;
              nearDoor.broken = false;
              nearDoor.open = false;
              this.sound.play('build');
              this.spawnParticles(nearDoor.x + nearDoor.w * 0.5, nearDoor.y + nearDoor.h * 0.5, '#D97706', 10);
              this.spawnText(nearDoor.x + nearDoor.w * 0.5, nearDoor.y - 12, '¡Puerta reconstruida!', '#4ADE80');
              this.showToast('Puerta reparada y asegurada.');
              this.emitHud();
            } else {
              this.showToast('Necesitas 2 Tablones y 2 Clavos para reparar la puerta.');
            }
            return true;
          }
        }
        if (nearStruct) {
          nearStruct.hp = Math.min(nearStruct.maxHp, nearStruct.hp + 50);
          this.sound.play('build');
          this.spawnText(nearStruct.x, nearStruct.y, '¡Reparado!', '#4ADE80');
          return true;
        }
      }
      if (modeId === 'pull_nails') {
        if (nearFurn) {
          nearFurn.disassembled = true;
          this.grantMaterial('nails', 5, nearFurn.x, nearFurn.y);
          this.grantMaterial('wood_planks', 2, nearFurn.x, nearFurn.y);
          return true;
        }
        if (nearObs && nearObs.kind === 'rubble_pile') {
          this.resolveObstacle(nearObs, 'nails', 4, 'Clavos recuperados de escombros');
          return true;
        }
      }
      if (modeId === 'smash' && nearObs && (nearObs.kind === 'cracked_wall' || nearObs.kind === 'cardboard_box')) {
        this.resolveObstacle(nearObs, 'bricks', 3, 'Muro / caja rota con martillo');
        return true;
      }
      this.performMeleeSwing(36, 58, 0.36, 1.0, 4, 0.6);
      return true;
    }

    // ---- FLAT / PHILLIPS SCREWDRIVER & PLIERS ----
    if (itemId === 'flat_screwdriver' || itemId === 'phillips_screwdriver' || itemId === 'pliers') {
      if (modeId === 'salvage_elec') {
        if (nearObs && (nearObs.kind === 'fuse_box' || nearObs.kind === 'broken_radio')) {
          this.resolveObstacle(nearObs, itemId === 'pliers' ? 'copper_wire' : 'electronics', 2, 'Componentes eléctricos extraídos');
          if (Math.random() < 0.5) this.grantMaterial('batteries', 1);
          return true;
        }
        if (nearCar && !nearCar.batteryTaken) {
          nearCar.batteryTaken = true;
          this.grantMaterial('batteries', 2, nearCar.x, nearCar.y);
          this.grantMaterial('copper_wire', 2, nearCar.x + 12, nearCar.y);
          return true;
        }
      }
      if (modeId === 'disarm') {
        if (nearCar && nearCar.alarmArmed) {
          nearCar.alarmArmed = false;
          this.sound.play('ui');
          this.showToast('Alarma de vehículo desactivada silenciosamente.');
          return true;
        }
        if (nearDoor && nearDoor.alarmed && !nearDoor.alarmDisarmed) {
          nearDoor.alarmDisarmed = true;
          this.sound.play('ui');
          this.showToast('Alarma de puerta desactivada.');
          return true;
        }
        if (nearObs && nearObs.kind === 'electric_trap') {
          this.resolveObstacle(nearObs, 'copper_wire', 2, '¡Trampa eléctrica desactivada!');
          return true;
        }
      }
      if (modeId === 'repair_elec') {
        if (nearObs && (nearObs.kind === 'generator' || nearObs.kind === 'broken_radio')) {
          nearObs.powered = true;
          nearObs.resolved = true;
          this.sound.play('blueprint');
          this.grantMaterial('electronics', 1);
          this.showToast(`${nearObs.kind === 'generator' ? 'Generador' : 'Radio'} reparado y funcionando.`);
          return true;
        }
      }
      if ((modeId === 'pry_battery' || modeId === 'car_parts' || modeId === 'pull_springs') && nearCar) {
        if (!nearCar.batteryTaken) {
          nearCar.batteryTaken = true;
          this.grantMaterial('car_battery', 1, nearCar.x, nearCar.y);
          this.grantMaterial('metal_springs', 2, nearCar.x + 10, nearCar.y);
          this.showToast('Batería de auto y resortes extraídos.');
          return true;
        }
      }
      if (modeId === 'cut_wire' && nearObs && (nearObs.kind === 'wire_mesh' || nearObs.kind === 'padlock_gate')) {
        this.resolveObstacle(nearObs, 'barbed_wire', 2, 'Malla cortada con pinzas.');
        return true;
      }
      this.performMeleeSwing(19, 48, 0.3);
      return true;
    }

    // ---- CROWBAR ----
    if (itemId === 'crowbar') {
      if (modeId === 'pry_door' && nearDoor && nearDoor.locked) {
        nearDoor.locked = false;
        nearDoor.open = true;
        this.sound.play('door');
        this.showToast('Puerta forzada con palanca.');
        return true;
      }
      if (modeId === 'pry_crate' && nearObs && (nearObs.kind === 'military_crate' || nearObs.kind === 'cardboard_box')) {
        this.resolveObstacle(nearObs, 'rifle_ammo', 8, 'Caja militar forzada: +Balas');
        this.grantMaterial('mre_ration', 1);
        return true;
      }
      if (modeId === 'pry_car' && nearCar && !nearCar.doorForced) {
        nearCar.doorForced = true;
        nearCar.alarmArmed = false;
        this.grantMaterial('scrap', 4, nearCar.x, nearCar.y);
        this.grantMaterial('gasoline', 1, nearCar.x + 10, nearCar.y);
        this.showToast('Baúl de auto forzado con éxito.');
        return true;
      }
      if (modeId === 'move_rubble' && nearObs && (nearObs.kind === 'rubble_pile' || nearObs.kind === 'padlock_gate')) {
        this.resolveObstacle(nearObs, 'scrap', 3, 'Escombros removidos.');
        return true;
      }
      this.performMeleeSwing(44, 66, 0.42, 1.0, 4, 0.4);
      return true;
    }

    // ---- WRENCH ----
    if (itemId === 'wrench') {
      if ((modeId === 'repair_pipe' || modeId === 'valve') && nearObs && nearObs.kind === 'water_pipe') {
        this.resolveObstacle(nearObs, 'purified_water', 2, 'Caño reparado: +Agua purificada');
        this.grantMaterial('pvc_pipes', 2);
        return true;
      }
      if (modeId === 'dismantle_car' && nearCar && !nearCar.engineDismantled) {
        nearCar.engineDismantled = true;
        this.grantMaterial('gears', 3, nearCar.x, nearCar.y);
        this.grantMaterial('motor_oil', 1, nearCar.x + 10, nearCar.y);
        this.grantMaterial('scrap', 4, nearCar.x - 10, nearCar.y);
        this.showToast('Motor desmontado: Engranajes, Aceite y Chatarra.');
        return true;
      }
      if (modeId === 'tighten' && nearStruct) {
        nearStruct.hp = Math.min(nearStruct.maxHp, nearStruct.hp + 55);
        this.sound.play('build');
        this.showToast('Estructura ajustada y reparada.');
        return true;
      }
      this.performMeleeSwing(38, 60, 0.42, 1.0, 4);
      return true;
    }

    // ---- HAND SAW ----
    if (itemId === 'hand_saw') {
      if (modeId === 'cut_planks') {
        if (countItem(p, 'wood_logs') >= 1) {
          consumeItem(p, 'wood_logs', 1);
          this.grantMaterial('wood_planks', 3);
          this.sound.play('hit');
          return true;
        }
        this.showToast('Necesitas 1 Tronco de madera para aserrar tablones.');
        return true;
      }
      if (modeId === 'silent_door' && nearDoor && !nearDoor.open) {
        nearDoor.locked = false;
        nearDoor.open = true;
        this.sound.play('door');
        this.showToast('Puerta aserrada en silencio.');
        return true;
      }
      if (modeId === 'dismantle_big' && nearFurn) {
        nearFurn.disassembled = true;
        this.grantMaterial('wood_planks', 4, nearFurn.x, nearFurn.y);
        this.grantMaterial('nails', 4, nearFurn.x + 10, nearFurn.y);
        return true;
      }
      if (modeId === 'stakes' && countItem(p, 'wood_planks') >= 2) {
        consumeItem(p, 'wood_planks', 2);
        this.grantMaterial('wood_fence', 1);
        return true;
      }
      this.performMeleeSwing(28, 58, 0.36, 2.2);
      return true;
    }

    // ---- HACKSAW ----
    if (itemId === 'hacksaw') {
      if ((modeId === 'cut_padlock' || modeId === 'cut_gate') && nearObs && (nearObs.kind === 'padlock_gate' || nearObs.kind === 'metal_gate' || nearObs.kind === 'wire_mesh')) {
        this.resolveObstacle(nearObs, 'padlock', 1, 'Metal cortado en silencio con Arco de Sierra.');
        this.grantMaterial('scrap', 3);
        return true;
      }
      if (modeId === 'cut_padlock' && nearDoor && nearDoor.locked) {
        nearDoor.locked = false;
        nearDoor.open = true;
        this.sound.play('door');
        this.showToast('Candado de puerta cortado en silencio.');
        return true;
      }
      if ((modeId === 'trim_metal' || modeId === 'dismantle_metal') && nearCar && !nearCar.depleted) {
        nearCar.hp -= 40;
        this.grantMaterial('sheet_metal', 2, nearCar.x, nearCar.y);
        if (nearCar.hp <= 0) nearCar.depleted = true;
        return true;
      }
      if (modeId === 'window_bars') {
        const b = this.world.buildings.find((bd) => bd.windows.some((w) => w.barred && Math.hypot(w.x - p.x, w.y - p.y) < 75));
        if (b) {
          const w = b.windows.find((win) => win.barred && Math.hypot(win.x - p.x, win.y - p.y) < 75)!;
          w.barred = false;
          this.grantMaterial('iron_pipes', 2);
          this.showToast('Barrotes de ventana cortados.');
          return true;
        }
      }
      this.performMeleeSwing(26, 58, 0.38);
      return true;
    }

    // ---- SHOVEL ----
    if (itemId === 'shovel') {
      if (modeId === 'dig' && nearObs && nearObs.kind === 'dig_spot') {
        this.sound.play('dig');
        this.resolveObstacle(nearObs, Math.random() < 0.5 ? 'canned_soup' : 'ammo', 4, '¡Suministro desenterrado!');
        return true;
      }
      if (modeId === 'trench') {
        const tx = p.x + Math.cos(p.angle) * 56 - 34;
        const ty = p.y + Math.sin(p.angle) * 56 - 16;
        this.structures.push({
          id: this.nextId('str'),
          kind: 'trench',
          x: tx,
          y: ty,
          w: 68,
          h: 32,
          hp: 200,
          maxHp: 200,
        });
        this.sound.play('dig');
        this.spawnParticles(tx + 34, ty + 16, '#78350F', 12);
        this.showToast('Zanja defensiva excavada.');
        return true;
      }
      if (modeId === 'clear_rubble' && nearObs && (nearObs.kind === 'rubble_pile' || nearObs.kind === 'stone_rock')) {
        this.sound.play('dig');
        this.resolveObstacle(nearObs, 'sand', 3, 'Arena y escombros limpiados.');
        return true;
      }
      if (modeId === 'bury' && nearObs && nearObs.kind === 'corpse_pile') {
        this.sound.play('dig');
        const zone = getZoneAt(this.world.zones, nearObs.x, nearObs.y);
        if (!zone.cleared) {
          zone.zombiesKilled = Math.min(zone.targetKills, zone.zombiesKilled + 1);
          if (zone.zombiesKilled >= zone.targetKills) {
            zone.cleared = true;
            this.stats.zonesCleared += 1;
          }
        }
        p.stress = Math.max(0, p.stress - 8);
        this.resolveObstacle(nearObs, undefined, 0, 'Restos enterrados (+Limpieza de zona)');
        return true;
      }
      this.performMeleeSwing(36, 70, 0.44, 1.0, 4);
      return true;
    }

    // ---- PICKAXE ----
    if (itemId === 'pickaxe') {
      if (modeId === 'mine' && nearObs && nearObs.kind === 'stone_rock') {
        this.resolveObstacle(nearObs, 'gravel_stone', 4, 'Piedra picada: +Grava y Arena');
        this.grantMaterial('sand', 2);
        return true;
      }
      if (modeId === 'break_wall' && nearObs && (nearObs.kind === 'cracked_wall' || nearObs.kind === 'secret_wall')) {
        this.emitNoise(p.x, p.y, 380, 'door_break', '#F59E0B');
        this.resolveObstacle(nearObs, 'bricks', 4, 'Muro derribado con Pico.');
        if (nearObs.kind === 'secret_wall') this.grantMaterial('medkit', 1);
        return true;
      }
      if (modeId === 'smash_lock' && nearObs && (nearObs.kind === 'padlock_gate' || nearObs.kind === 'metal_gate')) {
        this.emitNoise(p.x, p.y, 400, 'door_break', '#F59E0B');
        this.resolveObstacle(nearObs, 'scrap', 3, 'Candado/portón destrozado a picotazos.');
        return true;
      }
      if (modeId === 'extract_scrap' && (nearCar || (nearObs && nearObs.kind === 'rubble_pile'))) {
        if (nearCar) this.grantMaterial('scrap', 4, nearCar.x, nearCar.y);
        else if (nearObs) this.resolveObstacle(nearObs, 'scrap', 4);
        return true;
      }
      this.performMeleeSwing(56, 68, 0.48, 1.0, 4);
      return true;
    }

    // ---- SCISSORS / UTILITY KNIFE ----
    if (itemId === 'scissors') {
      if (modeId === 'cut_cloth' && nearFurn) {
        nearFurn.disassembled = true;
        this.grantMaterial('cloth_scraps', 4, nearFurn.x, nearFurn.y);
        return true;
      }
      if (modeId === 'make_bandage') {
        if (countItem(p, 'cloth_scraps') >= 2) {
          consumeItem(p, 'cloth_scraps', 2);
          this.grantMaterial('bandage', 1);
          return true;
        }
        this.showToast('Necesitas 2 Retazos de tela para cortar un Vendaje.');
        return true;
      }
      if (modeId === 'prune' && nearObs && (nearObs.kind === 'bush_pile' || nearObs.kind === 'wire_mesh')) {
        this.resolveObstacle(nearObs, 'rope', 2, 'Maleza podada.');
        return true;
      }
      this.performMeleeSwing(18, 46, 0.28);
      return true;
    }

    if (itemId === 'utility_knife') {
      if (modeId === 'open_box' && nearObs && nearObs.kind === 'cardboard_box') {
        this.resolveObstacle(nearObs, 'duct_tape', 2, 'Caja abierta: +Cinta y Provisiones');
        this.grantMaterial('crackers', 1);
        return true;
      }
      if (modeId === 'lift_panel') {
        const secret = this.world.obstacles.find((o) => o.kind === 'secret_wall' && Math.hypot(o.x - p.x, o.y - p.y) < 120);
        if (secret) {
          secret.discovered = true;
          this.resolveObstacle(secret, 'coins', 5, '¡Panel oculto levantado: +5 Monedas!');
          return true;
        }
      }
      if (modeId === 'craft_cut' && countItem(p, 'rubber') >= 1) {
        consumeItem(p, 'rubber', 1);
        this.grantMaterial('heavy_elastics', 2);
        return true;
      }
      this.performMeleeSwing(21, 48, 0.26);
      return true;
    }

    // ---- LUG WRENCH / ADJUSTABLE WRENCH ----
    if (itemId === 'lug_wrench' || itemId === 'adjustable_wrench') {
      if (modeId === 'tires' && nearCar && !nearCar.tiresTaken) {
        nearCar.tiresTaken = true;
        this.grantMaterial('rubber', 3, nearCar.x, nearCar.y);
        this.showToast('Neumáticos extraídos: +3 Caucho.');
        return true;
      }
      if (modeId === 'car_trunk' && nearCar && !nearCar.fuelTaken) {
        nearCar.fuelTaken = true;
        this.grantMaterial('gasoline', 2, nearCar.x, nearCar.y);
        this.showToast('Baúl y tanque saqueados: +2 Nafta.');
        return true;
      }
      if ((modeId === 'repair_gen' || modeId === 'bolts') && nearObs && nearObs.kind === 'generator') {
        nearObs.powered = true;
        nearObs.resolved = true;
        this.sound.play('blueprint');
        this.showToast('Generador puesto en marcha.');
        return true;
      }
      if (modeId === 'silent_hinge' && nearDoor && nearDoor.locked) {
        nearDoor.locked = false;
        nearDoor.open = true;
        this.sound.play('door');
        this.showToast('Bisagras desmontadas en silencio.');
        return true;
      }
      if (modeId === 'repair_heavy' && nearStruct) {
        nearStruct.hp = Math.min(nearStruct.maxHp, nearStruct.hp + 55);
        this.sound.play('build');
        return true;
      }
      this.performMeleeSwing(40, 62, 0.42, 1.0, 4, modeId === 'stun' ? 1.2 : 0);
      return true;
    }

    // ---- TAPE MEASURE & SPIRIT LEVEL ----
    if (itemId === 'tape_measure') {
      if (modeId === 'secret') {
        let count = 0;
        for (const o of this.world.obstacles) {
          if (o.kind === 'secret_wall' && Math.hypot(o.x - p.x, o.y - p.y) < 340) {
            o.discovered = true;
            count++;
          }
        }
        this.showToast(count > 0 ? `¡Cinta detectó ${count} pared(es) falsa(s) hueca(s)!` : 'Sin paredes falsas en 340px.');
        return true;
      }
      if (modeId === 'discount' && nearFurn) {
        nearFurn.disassembled = true;
        this.grantMaterial('wood_planks', 3, nearFurn.x, nearFurn.y);
        return true;
      }
      if (modeId === 'radar') {
        let minZ = Infinity;
        for (const z of this.world.zombies) {
          if (z.state !== 'ko') minZ = Math.min(minZ, Math.hypot(z.x - p.x, z.y - p.y));
        }
        this.showToast(minZ < 1200 ? `Peligro más cercano a ${Math.round(minZ)}px` : 'Sin zombies cercanos.');
        return true;
      }
      if (modeId === 'mark_lot') {
        this.baseX = p.x;
        this.baseY = p.y;
        this.showToast('Marcador de expansión base actualizado aquí.');
        return true;
      }
      this.showToast('Perímetro medido: listo para construir defensas.');
      return true;
    }

    if (itemId === 'spirit_level') {
      if (modeId === 'fortify' && nearStruct) {
        nearStruct.maxHp += 40;
        nearStruct.hp = nearStruct.maxHp;
        this.sound.play('build');
        this.showToast('Estructura nivelada y reforzada (+40 HP máx).');
        return true;
      }
      if (modeId === 'inspect_bldg') {
        let found = 0;
        for (const o of this.world.obstacles) {
          if ((o.kind === 'cracked_wall' || o.kind === 'secret_wall') && Math.hypot(o.x - p.x, o.y - p.y) < 340) {
            o.discovered = true;
            found++;
          }
        }
        this.showToast(`Inspección estructural: ${found} falla(s) o muro(s) hallados.`);
        return true;
      }
      if (modeId === 'boost_ai') {
        for (const s of this.world.survivors) {
          if (s.recruited && s.role === 'Constructor') s.workTimer = 0.5;
        }
        this.showToast('Constructores aliados acelerados.');
        return true;
      }
      if (modeId === 'level_ground' && nearObs && nearObs.kind === 'rubble_pile') {
        this.resolveObstacle(nearObs, 'gravel_stone', 3, 'Terreno nivelado.');
        return true;
      }
      this.showToast('Nivel de mesa calibrado.');
      return true;
    }

    // ---- WELDER ----
    if (itemId === 'welder') {
      if (modeId === 'weld_plate' && nearStruct) {
        if (countItem(p, 'steel_plates') > 0) {
          consumeItem(p, 'steel_plates', 1);
          nearStruct.maxHp += 120;
          nearStruct.hp = nearStruct.maxHp;
          this.sound.play('zap');
          this.spawnParticles(nearStruct.x, nearStruct.y, '#38BDF8', 12);
          this.showToast('¡Placa de acero soldada (+120 HP)!');
        } else {
          this.showToast('Necesitas 1 Placa de acero para soldar.');
        }
        return true;
      }
      if (modeId === 'repair_metal' && nearStruct) {
        nearStruct.hp = Math.min(nearStruct.maxHp, nearStruct.hp + 70);
        this.sound.play('zap');
        return true;
      }
      if (modeId === 'seal_door' && nearDoor && !nearDoor.open) {
        nearDoor.welded = true;
        nearDoor.hp = 260;
        this.sound.play('zap');
        this.showToast('Puerta sellada con soldadura.');
        return true;
      }
      if (modeId === 'unweld_box' && nearObs && nearObs.kind === 'military_crate') {
        this.resolveObstacle(nearObs, 'rifle_ammo', 10, 'Caja militar desoldada.');
        return true;
      }
      if (modeId === 'flash_arc') {
        this.strobeFlashTimer = 0.2;
        this.sound.play('zap');
        for (const z of this.world.zombies) {
          if (z.state !== 'ko' && Math.hypot(z.x - p.x, z.y - p.y) < 170) {
            this.damageZombie(z, 22, p.angle, 0);
            if (z.hp > 0) {
              z.state = 'recover';
              z.stateTimer = 1.6;
            }
          }
        }
        return true;
      }
      return true;
    }

    // ---- MULTIMETER ----
    if (itemId === 'multimeter') {
      if (modeId === 'detect_traps') {
        let found = 0;
        for (const o of this.world.obstacles) {
          if ((o.kind === 'electric_trap' || o.kind === 'fuse_box') && Math.hypot(o.x - p.x, o.y - p.y) < 360) {
            o.discovered = true;
            found++;
          }
        }
        if (nearDoor) {
          nearDoor.alarmInspected = true;
          this.showToast(
            nearDoor.alarmed && !nearDoor.alarmDisarmed
              ? '¡Multímetro: ALARMA ACTIVA en esta puerta!'
              : 'Multímetro: puerta sin alarma.'
          );
          return true;
        }
        if (nearCar) {
          nearCar.alarmInspected = true;
          this.showToast(
            nearCar.alarmArmed
              ? '¡Multímetro: ALARMA ACTIVA en este vehículo!'
              : 'Multímetro: vehículo sin alarma.'
          );
          return true;
        }
        this.showToast(found > 0 ? `Multímetro detectó ${found} trampa(s)/caja(s) eléctrica(s).` : 'Sin trampas ni alarmas detectadas cerca.');
        return true;
      }
      if (modeId === 'safe_salvage' && nearObs && (nearObs.kind === 'fuse_box' || nearObs.kind === 'electric_trap')) {
        this.resolveObstacle(nearObs, 'electronics', 2, 'Electrónica extraída intacta.');
        this.grantMaterial('batteries', 1);
        this.drainActiveToolDurability(2);
        return true;
      }
      if (modeId === 'check_power' && nearCar) {
        nearCar.alarmInspected = true;
        this.showToast(
          `${nearCar.alarmArmed ? '¡ALARMA ACTIVA!' : 'Sin alarma'} · ${nearCar.batteryTaken ? 'Sin batería' : 'Batería lista'}`
        );
        return true;
      }
      if (modeId === 'check_power' && nearDoor) {
        nearDoor.alarmInspected = true;
        this.showToast(nearDoor.alarmed && !nearDoor.alarmDisarmed ? '¡ALARMA ACTIVA en puerta!' : 'Puerta sin alarma.');
        return true;
      }
      if (modeId === 'diagnose' && nearObs && (nearObs.kind === 'generator' || nearObs.kind === 'broken_radio')) {
        nearObs.powered = true;
        nearObs.resolved = true;
        this.showToast('Diagnóstico completado y equipo calibrado.');
        return true;
      }
      const nearestFuse = this.world.obstacles.find((o) => !o.resolved && o.kind === 'fuse_box');
      this.showToast(
        nearestFuse
          ? `Caja eléctrica más cercana a ${Math.round(Math.hypot(nearestFuse.x - p.x, nearestFuse.y - p.y))}px`
          : 'Sin cajas de fusibles pendientes.'
      );
      return true;
    }

    // ---- WHISTLE ----
    if (itemId === 'whistle') {
      this.sound.play('whistle');
      if (modeId === 'lure') {
        this.emitNoise(p.x, p.y, 460, 'whistle', '#FACC15');
        this.showToast('¡Silbato! Zombies atraídos hacia aquí.');
        return true;
      }
      if (modeId === 'follow' || modeId === 'work' || modeId === 'defend' || modeId === 'attack') {
        const order: SurvivorOrder = modeId as SurvivorOrder;
        let count = 0;
        for (const s of this.world.survivors) {
          if (s.recruited) {
            s.aiOrder = order;
            s.taskState = 'idle';
            count++;
          }
        }
        const labels: Record<SurvivorOrder, string> = {
          follow: 'Seguirte',
          work: 'Trabajar',
          defend: 'Defender Base',
          attack: 'Atacar Zombies',
        };
        this.showToast(count > 0 ? `Orden a ${count} aliado(s): ${labels[order]}` : 'Aún no tienes aliados reclutados.');
        return true;
      }
      if (modeId === 'ping_hidden') {
        let replied = 0;
        for (const s of this.world.survivors) {
          if (!s.recruited && Math.hypot(s.x - p.x, s.y - p.y) < 1200) {
            s.replyTimer = 5.5;
            replied++;
          }
        }
        this.showToast(replied > 0 ? `¡${replied} superviviente(s) escondido(s) respondieron!` : 'Nadie respondió cerca.');
        return true;
      }
      return true;
    }

    // ---- LIGHTER / MATCHES ----
    if (itemId === 'lighter' || itemId === 'matches') {
      const consumeMatchIfNeeded = () => {
        if (itemId === 'matches') {
          if (!consumeItem(p, 'matches', 1)) return false;
        }
        return true;
      };
      if (modeId === 'ignite' || modeId === 'trap_fuse') {
        if (nearStruct && nearStruct.kind === 'campfire') {
          if (!consumeMatchIfNeeded()) return true;
          nearStruct.lit = true;
          nearStruct.fuelTimer = 140;
          this.sound.play('fire');
          this.showToast('¡Fogata encendida!');
          return true;
        }
        if (nearObs && nearObs.kind === 'gas_puddle') {
          if (!consumeMatchIfNeeded()) return true;
          nearObs.kind = 'fire_patch';
          nearObs.life = 16;
          this.sound.play('fire');
          this.showToast('¡Charco de combustible incendiado!');
          return true;
        }
      }
      if (modeId === 'torch' || modeId === 'spark') {
        if (!consumeMatchIfNeeded()) return true;
        p.lighterLitTimer = itemId === 'lighter' ? 16 : 8;
        this.sound.play('fire');
        this.showToast(itemId === 'lighter' ? 'Llama de encendedor activa' : 'Fósforo encendido brevemente');
        return true;
      }
      if (modeId === 'burn_trash' && nearObs && (nearObs.kind === 'bush_pile' || nearObs.kind === 'corpse_pile')) {
        if (!consumeMatchIfNeeded()) return true;
        this.sound.play('fire');
        this.resolveObstacle(nearObs, 'charcoal', 2, 'Restos quemados: +2 Carbón vegetal');
        return true;
      }
      if (modeId === 'molotov_lit' && countItem(p, 'molotov') > 0) {
        consumeItem(p, 'molotov', 1);
        this.projectiles.push({
          id: this.nextId('mol'),
          x: p.x + Math.cos(p.angle) * 20,
          y: p.y + Math.sin(p.angle) * 20,
          vx: Math.cos(p.angle) * 440,
          vy: Math.sin(p.angle) * 440,
          damage: 55,
          life: 0.55,
          maxLife: 0.55,
          kind: 'molotov',
          fromPlayer: true,
          rot: 0,
        });
        this.sound.play('fire');
        return true;
      }
      if (modeId === 'throw_match') {
        if (!consumeMatchIfNeeded()) return true;
        this.projectiles.push({
          id: this.nextId('mat'),
          x: p.x + Math.cos(p.angle) * 18,
          y: p.y + Math.sin(p.angle) * 18,
          vx: Math.cos(p.angle) * 380,
          vy: Math.sin(p.angle) * 380,
          damage: 10,
          life: 0.5,
          maxLife: 0.5,
          kind: 'match',
          fromPlayer: true,
        });
        this.sound.play('fire');
        return true;
      }
      if (modeId === 'cauterize') {
        if (p.bleeding) {
          p.bleeding = false;
          p.hp = Math.max(1, p.hp - 4);
          this.sound.play('fire');
          this.showToast('Hemorragia cauterizada (-4 HP).');
        } else {
          this.showToast('No tienes sangrado activo.');
        }
        return true;
      }
      if (modeId === 'sterilize') {
        if (p.sick && countItem(p, 'ethyl_alcohol') > 0) {
          consumeItem(p, 'ethyl_alcohol', 1);
          consumeMatchIfNeeded();
          p.sick = false;
          this.sound.play('fire');
          this.showToast('Herida esterilizada: enfermedad curada.');
        } else {
          this.showToast('Requiere estar enfermo y llevar Alcohol etílico.');
        }
        return true;
      }
      p.lighterLitTimer = itemId === 'lighter' ? 12 : 6;
      return true;
    }

    // ---- PISTOL / RIFLE / CROSSBOW / SPIKED BAT ----
    if (itemId === 'pistol') {
      if (modeId === 'shoot') this.fireRangedWeapon('pistol', 1);
      else if (modeId === 'warning') {
        if (countItem(p, 'ammo') > 0) {
          consumeItem(p, 'ammo', 1);
          this.sound.play('gun');
          this.emitNoise(p.x + Math.cos(p.angle) * 260, p.y + Math.sin(p.angle) * 260, 520, 'gun', '#FBBF24');
          this.showToast('Disparo de advertencia al aire.');
        } else this.showToast('Sin balas.');
      } else if (modeId === 'shoot_lock') {
        if (nearObs && (nearObs.kind === 'padlock_gate' || nearObs.kind === 'metal_gate') && countItem(p, 'ammo') > 0) {
          consumeItem(p, 'ammo', 1);
          this.sound.play('gun');
          this.emitNoise(p.x, p.y, 580, 'gun', '#F87171');
          this.resolveObstacle(nearObs, 'scrap', 2, 'Candado volado de un disparo.');
        } else if (nearDoor && nearDoor.locked && countItem(p, 'ammo') > 0) {
          consumeItem(p, 'ammo', 1);
          nearDoor.locked = false;
          nearDoor.open = true;
          this.sound.play('gun');
          this.emitNoise(p.x, p.y, 580, 'gun', '#F87171');
          this.showToast('Cerradura destruida a tiros.');
        } else this.fireRangedWeapon('pistol', 1);
      } else if (modeId === 'whip') {
        this.performMeleeSwing(24, 54, 0.34, 1.0, 3, 0.6);
      } else if (modeId === 'unload') {
        this.showToast(`Munición lista: ${countItem(p, 'ammo')} balas.`);
      }
      return true;
    }

    if (itemId === 'rifle') {
      if (modeId === 'snipe') this.fireRangedWeapon('rifle', 1);
      else if (modeId === 'zoom') {
        p.zoomActive = !p.zoomActive;
        this.showToast(p.zoomActive ? 'Mira táctica activada' : 'Mira táctica desactivada');
      } else if (modeId === 'pierce') {
        this.fireRangedWeapon('rifle', 1.15, true);
      } else if (modeId === 'buttstock') {
        this.performMeleeSwing(30, 58, 0.38, 1.0, 4, 0.8);
      } else {
        this.showToast(`Rifle verificado (${countItem(p, 'rifle_ammo')} balas).`);
      }
      return true;
    }

    if (itemId === 'crossbow') {
      if (modeId === 'silent') this.fireRangedWeapon('crossbow', 1);
      else if (modeId === 'recover') {
        this.grantMaterial('arrows', 2);
        this.showToast('Flechas recuperadas del entorno.');
      } else if (modeId === 'heavy_draw') this.fireRangedWeapon('crossbow', 1.35);
      else if (modeId === 'distract_shot') this.fireRangedWeapon('crossbow', 0.8, false, true);
      else if (modeId === 'quick_shot') this.fireRangedWeapon('crossbow', 0.85);
      return true;
    }

    if (itemId === 'spiked_bat') {
      if (modeId === 'stun_hit') this.performMeleeSwing(46, 72, 0.48, 1.0, 3, 1.4);
      else if (modeId === 'smash_wood' && nearObs && (nearObs.kind === 'cardboard_box' || nearObs.kind === 'rubble_pile')) {
        this.resolveObstacle(nearObs, 'wood_planks', 2, 'Cajas rotas con bate.');
      } else if (modeId === 'break_glass' && nearObs && nearObs.kind === 'cracked_wall') {
        this.resolveObstacle(nearObs, 'broken_glass', 2, 'Estructura rota.');
      } else if (modeId === 'push') {
        this.performMeleeSwing(36, 76, 0.4, 1.0, 5);
      } else {
        this.performMeleeSwing(54, 72, 0.45, 1.0, 4);
      }
      return true;
    }

    if (itemId === 'sledgehammer') {
      if (modeId === 'break_door' && nearDoor && !nearDoor.open && !nearDoor.broken) {
        if (!spendStamina(p, HEAVY_SWING_STAMINA_COST)) {
          this.sound.play('pant');
          this.showToast('¡Sin estamina para reventar la puerta!');
          return true;
        }
        nearDoor.locked = false;
        nearDoor.welded = false;
        nearDoor.open = true;
        nearDoor.broken = true;
        nearDoor.hp = 0;
        nearDoor.maxHp = getDoorMaxHp(nearDoor);
        this.spawnParticles(nearDoor.x + nearDoor.w * 0.5, nearDoor.y + nearDoor.h * 0.5, '#92400E', 16);
        this.emitNoise(p.x, p.y, 480, 'demolition', '#F59E0B');
        this.sound.play('wall_break');
        this.trauma = Math.min(1, this.trauma + 0.45);
        this.drainActiveToolDurability(3);
        this.showToast('¡Puerta reventada con el Mazo!');
        return true;
      }
      if (modeId === 'rubble' && nearObs && (nearObs.kind === 'rubble_pile' || nearObs.kind === 'stone_rock' || nearObs.kind === 'cracked_wall')) {
        if (!spendStamina(p, HEAVY_SWING_STAMINA_COST)) {
          this.sound.play('pant');
          this.showToast('¡Sin estamina!');
          return true;
        }
        this.emitNoise(p.x, p.y, 420, 'demolition', '#F59E0B');
        this.sound.play('wall_break');
        this.resolveObstacle(nearObs, 'bricks', 3, '¡Escombro pulverizado!');
        this.drainActiveToolDurability(2);
        return true;
      }
      if (modeId === 'stun_slam') {
        if (!spendStamina(p, HEAVY_SWING_STAMINA_COST)) {
          this.sound.play('pant');
          this.showToast('¡Sin estamina para impacto aturdidor!');
          return true;
        }
        p.attackDuration = 0.58;
        p.attackTimer = 0.58;
        this.sound.play('wall_break');
        this.trauma = Math.min(1, this.trauma + 0.48);
        this.spawnParticles(p.x, p.y, '#A89B8E', 16);
        this.emitNoise(p.x, p.y, 460, 'demolition', '#F59E0B');
        let stunned = 0;
        for (const z of this.world.zombies) {
          if (z.state === 'ko') continue;
          if (Math.hypot(z.x - p.x, z.y - p.y) <= 135) {
            this.damageZombie(z, 40, Math.atan2(z.y - p.y, z.x - p.x), 34);
            if (z.hp > 0) {
              z.state = 'recover';
              z.stateTimer = 1.65;
              this.spawnText(z.x, z.y - 34, '¡Aturdido!', '#FACC15');
            }
            stunned++;
          }
        }
        this.drainActiveToolDurability(3);
        this.showToast(stunned > 0 ? `¡Onda de impacto! ${stunned} zombie(s) aturdidos.` : 'Impacto sísmico: atrajo atención.');
        return true;
      }
      // 'demolish' and 'smash' delegate directly to performMeleeSwing (which also damages BreakableWalls!)
      this.performMeleeSwing(modeId === 'demolish' ? 68 : 74, 80, 0.56, 1.5, 5, modeId === 'smash' ? 0.65 : 0.35);
      return true;
    }

    return false;
  }

  private damageZombie(z: Zombie, dmg: number, hitAngle: number, kb = 0): void {
    if (z.state === 'ko') return;
    z.hp -= dmg;
    z.hitFlash = 0.16;
    z.state = 'chase';
    z.lastKnownX = this.player.x;
    z.lastKnownY = this.player.y;
    z.investigateTimer = 4.2;
    z.targetDoorId = undefined;
    const appliedKb = z.kind === 'mutant' ? Math.min(2, kb * 0.5) : kb;
    if (appliedKb > 0) {
      this.moveWithCollisions(z, Math.cos(hitAngle) * appliedKb, Math.sin(hitAngle) * appliedKb);
    }
    this.sound.play('hit');
    this.spawnParticles(z.x, z.y, '#84CC16', 10);
    this.spawnText(z.x, z.y - 20, `-${Math.round(dmg)}`, '#F87171');

    if (z.hp <= 0) {
      z.hp = 0;
      z.state = 'ko';
      z.deathTimer = 0;
      z.koTimer = 3.2;
      this.hitstopTimer = 0.04;
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.stats.zombiesKilled += 1;

      const drops = rollZombieLoot(z.kind, z.profession);
      for (let i = 0; i < drops.length; i++) {
        const ang = (i / Math.max(1, drops.length)) * Math.PI * 2;
        this.dropLoot(z.x + Math.cos(ang) * 18, z.y + Math.sin(ang) * 18, drops[i].itemId, drops[i].count);
      }

      const zone = this.world.zones.find((zn) => zn.id === z.zoneId);
      if (zone && !zone.cleared) {
        zone.zombiesKilled += 1;
        if (zone.zombiesKilled >= zone.targetKills) {
          zone.cleared = true;
          this.stats.zonesCleared += 1;
          this.sound.play('rescue');
          this.showToast(`¡Zona ${zone.name} SEGURA! Se ha formado una comunidad aliada.`);
          this.world.survivors.push({
            id: this.nextId('comm'),
            name: 'Colono',
            role: 'Recolector',
            zoneId: zone.id,
            x: zone.x + 1140,
            y: zone.y + 1140,
            vx: 0,
            vy: 0,
            radius: 15,
            angle: 0,
            hp: 100,
            maxHp: 100,
            recruited: true,
            scared: false,
            aiOrder: 'defend',
            shirtColor: '#465047',
            hairColor: '#1F1B1A',
            walkPhase: 0,
            workTimer: 6,
            attackCooldown: 0,
            homeX: this.baseX,
            homeY: this.baseY,
            statusBubble: 'Comunidad Segura',
          });
        }
      }
      this.emitHud();
    }
  }

  private dropLoot(x: number, y: number, itemId: ItemId, count: number): void {
    this.groundLoot.push({
      id: this.nextId('loot'),
      x,
      y,
      itemId,
      count,
      bobPhase: Math.random() * 6,
    });
  }

  private tryInteract(): void {
    const p = this.player;
    const target = this.findNearestInteractable();
    if (!target) return;

    if (target.kind === 'platform_chest') {
      const ch = target.platform.chest;
      if (!ch || ch.looted) return;
      const res = addItemToInventory(p, ch.itemId, ch.count);
      ch.looted = true;
      this.sound.play('blueprint');
      if (res.added > 0) {
        this.spawnText(target.x, target.y - 22, `+${res.added} ${ITEM_DEFS[ch.itemId].name}`, '#FDE047');
        this.showToast(`¡Cofre en altura saqueado! +${res.added} ${ITEM_DEFS[ch.itemId].name}`);
      } else {
        this.dropLoot(target.x, target.y, ch.itemId, ch.count);
      }
      this.emitHud();
      return;
    }

    if (target.kind === 'ground_loot') {
      const idx = this.groundLoot.findIndex((gl) => gl.id === target.loot.id);
      if (idx === -1) return;
      const gl = this.groundLoot[idx];
      const res = addItemToInventory(p, gl.itemId, gl.count);
      if (res.equippedBackpack) {
        this.sound.play('blueprint');
        this.showToast('¡Mochila equipada! Pulsa I o Tab para abrir tu inventario.');
        this.groundLoot.splice(idx, 1);
        this.emitHud();
      } else if (res.added > 0) {
        this.sound.play('pickup');
        this.spawnText(gl.x, gl.y - 12, `+${res.added} ${ITEM_DEFS[gl.itemId].name}`, '#FDE047');
        gl.count -= res.added;
        if (gl.count <= 0) this.groundLoot.splice(idx, 1);
        this.emitHud();
      } else {
        this.showToast('Sin espacio: equipa la Mochila primero.');
      }
      return;
    }

    if (target.kind === 'door') {
      const d = target.door;
      if (d.broken) {
        this.showToast('Puerta rota: repárala con Martillo (2 Tablones y 2 Clavos).');
        return;
      }
      if (d.welded) {
        this.showToast('Puerta soldada: usa Soldador o Pico para romperla.');
        return;
      }
      if (d.locked) {
        if (countItem(p, 'pocket_knife') > 0 || countItem(p, 'swiss_knife') > 0 || countItem(p, 'crowbar') > 0 || countItem(p, 'hacksaw') > 0) {
          d.locked = false;
          d.open = true;
          this.sound.play('door');
          this.showToast('Cerradura abierta con tu herramienta.');
        } else {
          this.showToast('Puerta cerrada con llave: necesitas Navaja, Palanca o Sierra.');
        }
        return;
      }
      if (d.alarmed && !d.alarmDisarmed && !d.open) {
        d.alarmDisarmed = true;
        this.sound.play('alarm');
        const ax = d.x + d.w * 0.5;
        const ay = d.y + d.h * 0.5;
        this.emitNoise(ax, ay, 1050, 'alarm', '#991B1B');
        this.registerNoiseBeacon(ax, ay, 1050, 'alarm', '#991B1B', 1.25, 9);
      }
      d.open = !d.open;
      this.sound.play('door');
      return;
    }

    if (target.kind === 'structure') {
      const s = target.structure;
      if (s.kind === 'wood_door' || s.kind === 'metal_gate') {
        s.isOpen = !s.isOpen;
        this.sound.play('door');
        return;
      }
      if (s.kind === 'campfire') {
        if (s.lit === false) {
          if (countItem(p, 'lighter') > 0 || countItem(p, 'matches') > 0) {
            if (countItem(p, 'lighter') <= 0) consumeItem(p, 'matches', 1);
            s.lit = true;
            s.fuelTimer = 140;
            this.sound.play('fire');
            this.showToast('¡Fogata encendida!');
          } else {
            this.showToast('Necesitas Encendedor o Fósforos para encender.');
          }
        } else if (countItem(p, 'dirty_water') > 0) {
          consumeItem(p, 'dirty_water', 1);
          this.grantMaterial('purified_water', 1, s.x + s.w * 0.5, s.y);
          this.sound.play('boil');
          this.showToast('¡Agua hervida y purificada!');
        } else {
          this.showToast('Fogata encendida: trae Agua sucia o pulsa [C] para cocinar.');
        }
        this.emitHud();
        return;
      }
      if (s.kind === 'lantern') {
        if (s.lit === false && countItem(p, 'batteries') > 0) {
          consumeItem(p, 'batteries', 1);
          s.lit = true;
          s.fuelTimer = 220;
          this.sound.play('ui');
          this.showToast('Farol recargado con Pila AA/AAA.');
        } else {
          s.lit = s.lit === false;
          this.sound.play('ui');
        }
        this.emitHud();
        return;
      }
      if (s.kind === 'chest') {
        if (this.communityWoodStored > 0) {
          const take = Math.min(8, this.communityWoodStored);
          this.communityWoodStored -= take;
          this.grantMaterial('wood_logs', take, s.x + s.w * 0.5, s.y);
          this.sound.play('pickup');
          this.showToast(`Retiraste ${take} Troncos del almacén comunitario.`);
        } else {
          this.showToast('Almacén comunitario vacío. Ordena a tus Recolectores trabajar.');
        }
        this.emitHud();
        return;
      }
      return;
    }

    if (target.kind === 'camp_tent') {
      target.tent.looted = true;
      const drops = rollCampsiteLoot();
      if (drops.length === 0) {
        this.spawnText(target.x, target.y - 18, 'Carpa vacía...', '#94A3B8');
      } else {
        this.sound.play('pickup');
        for (const d of drops) this.grantMaterial(d.itemId, d.count, target.x, target.y);
      }
      this.emitHud();
      return;
    }

    if (target.kind === 'camp_crate') {
      target.campsite.crateLooted = true;
      const drops = rollCampsiteLoot();
      if (drops.length === 0) {
        this.spawnText(target.x, target.y - 18, 'Caja vacía...', '#94A3B8');
      } else {
        this.sound.play('pickup');
        for (const d of drops) this.grantMaterial(d.itemId, d.count, target.x, target.y);
      }
      this.emitHud();
      return;
    }

    if (target.kind === 'camp_fire') {
      const c = target.campsite;
      if (!c.fireLit) {
        if (countItem(p, 'lighter') > 0 || countItem(p, 'matches') > 0) {
          if (countItem(p, 'lighter') <= 0) consumeItem(p, 'matches', 1);
          c.fireLit = true;
          c.fireFuel = 140;
          this.sound.play('fire');
          this.showToast('¡Fogata de campamento encendida!');
        } else {
          this.showToast('Necesitas Encendedor o Fósforos para encenderla.');
        }
      } else if (countItem(p, 'dirty_water') > 0) {
        consumeItem(p, 'dirty_water', 1);
        this.grantMaterial('purified_water', 1, c.fireX, c.fireY);
        this.sound.play('boil');
        this.showToast('¡Agua hervida en el campamento!');
      } else {
        this.showToast('Fogata lista para hervir agua o cocinar.');
      }
      this.emitHud();
      return;
    }

    if (target.kind === 'water_shore') {
      this.grantMaterial('dirty_water', 1, p.x, p.y - 20);
      this.sound.play('water_fill');
      this.showToast('Recogiste Agua sin purificar. Hiérvela o usa Filtro/Pastilla.');
      this.emitHud();
      return;
    }

    if (target.kind === 'car') {
      const car = target.prop;
      if (car.alarmArmed) {
        car.alarmArmed = false;
        this.sound.play('alarm');
        this.emitNoise(car.x, car.y, 1050, 'alarm', '#991B1B');
        this.registerNoiseBeacon(car.x, car.y, 1050, 'alarm', '#991B1B', 1.25, 9);
      }
      if (!car.doorForced) {
        car.doorForced = true;
        const drops = rollVehicleLoot(car.vehicleType);
        if (drops.length === 0) {
          this.spawnText(car.x, car.y - 20, 'Vehículo vacío...', '#94A3B8');
        } else {
          this.sound.play('pickup');
          for (const d of drops) this.grantMaterial(d.itemId, d.count, car.x, car.y);
        }
        this.emitHud();
      }
      return;
    }

    if (target.kind === 'obstacle') {
      const obs = target.obstacle;
      if (obs.kind === 'cardboard_box') {
        const r = Math.random();
        if (r < 0.60) {
          this.resolveObstacle(obs, undefined, 0, 'Caja vacía...');
        } else if (r < 0.88) {
          this.resolveObstacle(obs, Math.random() < 0.5 ? 'cloth_scraps' : 'scrap', 1, 'Caja revisada: +Restos');
        } else if (r < 0.94) {
          this.resolveObstacle(obs, 'batteries', 1, '¡Caja con Pila AA/AAA!');
        } else {
          this.resolveObstacle(obs, 'canned_peas', 1, '¡Caja con Lata de arvejas!');
        }
      } else {
        this.showToast(`Usa la herramienta adecuada (Modo Clic Izq) sobre ${obs.kind.replace('_', ' ')}.`);
      }
      return;
    }

    if (target.kind === 'survivor') {
      const s = target.survivor;
      const nearbyDanger = this.world.zombies.some(
        (z) => z.state !== 'ko' && Math.hypot(z.x - s.x, z.y - s.y) < 240
      );
      if (nearbyDanger) {
        this.showToast('¡Elimina a los zombies cercanos antes de rescatar al superviviente!');
        return;
      }
      s.recruited = true;
      s.scared = false;
      s.aiOrder = 'defend';
      s.homeX = this.baseX;
      s.homeY = this.baseY;
      this.stats.survivorsRecruited += 1;
      this.sound.play('rescue');
      this.showToast(`¡${s.name} (${s.role}) se ha unido a tu comunidad!`);
      this.emitHud();
      return;
    }

    if (target.kind === 'furniture') {
      const f = target.furniture;
      if (f.kind === 'blueprint_table') {
        const zone = getZoneAt(this.world.zones, f.x, f.y);
        zone.blacksmithDiscovered = true;
        if (!f.looted) {
          f.looted = true;
          zone.blueprintClaimed = true;
          const tier1 = RECIPE_DEFS.filter((r) => r.requiresBlueprint && r.blueprintTier === 1);
          const tier2 = RECIPE_DEFS.filter((r) => r.requiresBlueprint && r.blueprintTier === 2);
          const alreadyHasT1 = tier1.every((r) => this.unlockedRecipes.has(r.id));
          const pool = alreadyHasT1 ? tier2 : tier1;
          let unlockedNow = 0;
          for (const r of pool) {
            if (!this.unlockedRecipes.has(r.id)) {
              this.unlockedRecipes.add(r.id);
              unlockedNow++;
            }
          }
          if (unlockedNow === 0) {
            this.dropLoot(f.x + 20, f.y + 30, 'steel_plates', 3);
            this.dropLoot(f.x - 10, f.y + 30, 'arrows', 12);
            this.showToast('Planos ya aprendidos — Recibiste Placas de acero y Flechas.');
          } else {
            this.stats.blueprintsUnlocked += unlockedNow;
            this.sound.play('blueprint');
            this.showToast(`¡${unlockedNow} planos desbloqueados! Pulsa C para fabricar y construir.`);
          }
          this.emitHud();
        } else {
          this.setOverlay('crafting');
        }
        return;
      }

      if (!f.looted) {
        f.looted = true;
        this.sound.play('pickup');
        this.spawnFurnitureLoot(f, p.x, p.y);
        this.emitHud();
      }
    }
  }

  private spawnFurnitureLoot(f: FurnitureObj, px: number, py: number): void {
    const drops = rollLootPool(f.lootPool, this.player.hasBackpack);
    if (drops.length === 0) {
      this.spawnText(px, py - 22, 'Vacío...', '#94A3B8');
      return;
    }
    for (const d of drops) {
      const res = addItemToInventory(this.player, d.itemId, d.count);
      if (res.equippedBackpack) {
        this.sound.play('blueprint');
        this.showToast('¡Encontraste una Mochila! Pulsa I o Tab para abrir tu inventario.');
      } else if (res.added > 0) {
        this.spawnText(px, py - 22, `+${res.added} ${ITEM_DEFS[d.itemId].name}`, '#FDE047');
      } else {
        this.dropLoot(f.x + f.w * 0.5, f.y + f.h * 0.5, d.itemId, d.count);
      }
    }
  }

  private hasWorldLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    return hasBuildingLineOfSight(x1, y1, x2, y2, this.world.buildings);
  }

  private findNearestInteractable():
    | { kind: 'door'; door: DoorObj; x: number; y: number; prompt: string }
    | { kind: 'furniture'; furniture: FurnitureObj; x: number; y: number; prompt: string }
    | { kind: 'survivor'; survivor: Survivor; x: number; y: number; prompt: string }
    | { kind: 'car'; prop: WorldProp; x: number; y: number; prompt: string }
    | { kind: 'obstacle'; obstacle: WorldObstacle; x: number; y: number; prompt: string }
    | { kind: 'structure'; structure: PlayerStructure; x: number; y: number; prompt: string }
    | { kind: 'camp_tent'; campsite: Campsite; tent: Campsite['tents'][number]; x: number; y: number; prompt: string }
    | { kind: 'camp_crate'; campsite: Campsite; x: number; y: number; prompt: string }
    | { kind: 'camp_fire'; campsite: Campsite; x: number; y: number; prompt: string }
    | { kind: 'platform_chest'; platform: ElevationPlatform; x: number; y: number; prompt: string }
    | { kind: 'water_shore'; x: number; y: number; prompt: string }
    | { kind: 'ground_loot'; loot: GroundLoot; x: number; y: number; prompt: string }
    | null {
    const p = this.player;
    let bestDist = 78;
    let result: ReturnType<GameEngine['findNearestInteractable']> = null;

    for (const pl of this.world.platforms) {
      if (!pl.chest || pl.chest.looted) continue;
      const cx = pl.x + pl.w * 0.5;
      const cy = pl.y + pl.h * 0.5;
      const d = Math.hypot(cx - p.x, cy - p.y);
      if (d < bestDist && p.z >= pl.heightM - 0.85) {
        bestDist = d;
        result = {
          kind: 'platform_chest',
          platform: pl,
          x: cx,
          y: cy,
          prompt: '[E] Abrir cofre elevado',
        };
      }
    }

    for (const gl of this.groundLoot) {
      const d = Math.hypot(gl.x - p.x, gl.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        const label = ITEM_DEFS[gl.itemId]?.name ?? gl.itemId;
        result = {
          kind: 'ground_loot',
          loot: gl,
          x: gl.x,
          y: gl.y,
          prompt: gl.count > 1 ? `[E] Recoger ${label} x${gl.count}` : `[E] Recoger ${label}`,
        };
      }
    }

    for (const s of this.world.survivors) {
      if (s.recruited) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < bestDist) {
        const containingBldg = this.world.buildings.find((b) => isInsideBuilding(s.x, s.y, b));
        if (
          containingBldg &&
          (!isInsideBuilding(p.x, p.y, containingBldg) || !hasInteriorLineOfSight(p.x, p.y, s.x, s.y, containingBldg))
        ) {
          continue;
        }
        bestDist = d;
        result = { kind: 'survivor', survivor: s, x: s.x, y: s.y, prompt: `[E] Rescatar a ${s.name}` };
      }
    }

    for (const st of this.structures) {
      if (st.kind !== 'wood_door' && st.kind !== 'metal_gate' && st.kind !== 'campfire' && st.kind !== 'chest' && st.kind !== 'lantern') continue;
      const cx = st.x + st.w * 0.5;
      const cy = st.y + st.h * 0.5;
      const d = Math.hypot(cx - p.x, cy - p.y);
      if (d < Math.min(bestDist, 68)) {
        bestDist = d;
        const prompt =
          st.kind === 'wood_door'
            ? st.isOpen
              ? '[E] Cerrar puerta'
              : '[E] Abrir puerta'
            : st.kind === 'metal_gate'
              ? st.isOpen
                ? '[E] Cerrar portón'
                : '[E] Abrir portón'
              : st.kind === 'campfire'
                ? st.lit === false
                  ? '[E] Encender fogata'
                  : countItem(p, 'dirty_water') > 0
                    ? '[E] Hervir agua'
                    : '[E] Fogata activa'
                : st.kind === 'lantern'
                  ? st.lit === false
                    ? '[E] Encender/Recargar farol'
                    : '[E] Apagar farol'
                  : `[E] Almacén (${this.communityWoodStored} madera)`;
        result = { kind: 'structure', structure: st, x: cx, y: cy, prompt };
      }
    }

    for (const b of this.world.buildings) {
      if (p.x < b.x - 80 || p.x > b.x + b.w + 80 || p.y < b.y - 80 || p.y > b.y + b.h + 80) continue;

      if (isInsideBuilding(p.x, p.y, b)) {
        for (const f of b.furniture) {
          if (!f.lootable || f.disassembled) continue;
          if (f.looted && f.kind !== 'blueprint_table') continue;
          const cx = f.x + f.w * 0.5;
          const cy = f.y + f.h * 0.5;
          const d = Math.hypot(cx - p.x, cy - p.y);
          if (d < Math.min(bestDist, 62) && hasInteriorLineOfSight(p.x, p.y, cx, cy, b)) {
            bestDist = d;
            const prompt =
              f.kind === 'blueprint_table'
                ? f.looted
                  ? '[E] Abrir Mesa de Planos'
                  : '[E] Desbloquear Planos de Herrería'
                : '[E] Saquear';
            result = { kind: 'furniture', furniture: f, x: cx, y: cy, prompt };
          }
        }
      }

      for (const door of b.doors) {
        const cx = door.x + door.w * 0.5;
        const cy = door.y + door.h * 0.5;
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < Math.min(bestDist, 64)) {
          bestDist = d;
          result = { kind: 'door', door, x: cx, y: cy, prompt: getDoorPrompt(door) };
        }
      }
    }

    for (const c of this.world.campsites) {
      if (Math.hypot(c.x - p.x, c.y - p.y) > 260) continue;
      for (const tent of c.tents) {
        if (tent.looted) continue;
        const d = Math.hypot(tent.x - p.x, tent.y - p.y);
        if (d < Math.min(bestDist, 62)) {
          bestDist = d;
          result = { kind: 'camp_tent', campsite: c, tent, x: tent.x, y: tent.y, prompt: '[E] Revisar carpa' };
        }
      }
      if (!c.crateLooted) {
        const dCrate = Math.hypot(c.crateX - p.x, c.crateY - p.y);
        if (dCrate < Math.min(bestDist, 56)) {
          bestDist = dCrate;
          result = { kind: 'camp_crate', campsite: c, x: c.crateX, y: c.crateY, prompt: '[E] Abrir caja de campamento' };
        }
      }
      const dFire = Math.hypot(c.fireX - p.x, c.fireY - p.y);
      if (dFire < Math.min(bestDist, 58)) {
        bestDist = dFire;
        const prompt = !c.fireLit
          ? '[E] Encender fogata'
          : countItem(p, 'dirty_water') > 0
            ? '[E] Hervir agua'
            : '[E] Fogata activa';
        result = { kind: 'camp_fire', campsite: c, x: c.fireX, y: c.fireY, prompt };
      }
    }

    for (const prop of this.world.props) {
      if (prop.depleted || prop.kind !== 'scrap_car' || prop.doorForced) continue;
      const d = Math.hypot(prop.x - p.x, prop.y - p.y);
      if (d < Math.min(bestDist, 66)) {
        bestDist = d;
        result = {
          kind: 'car',
          prop,
          x: prop.x,
          y: prop.y,
          prompt: getVehiclePrompt(prop),
        };
      }
    }

    for (const obs of this.world.obstacles) {
      if (obs.resolved || obs.kind !== 'cardboard_box') continue;
      const cx = obs.x + obs.w * 0.5;
      const cy = obs.y + obs.h * 0.5;
      const d = Math.hypot(cx - p.x, cy - p.y);
      if (d < Math.min(bestDist, 56)) {
        bestDist = d;
        result = { kind: 'obstacle', obstacle: obs, x: cx, y: cy, prompt: '[E] Abrir caja' };
      }
    }

    if (!result && isNearWaterShore(p.x, p.y, this.world.waterBodies, 70)) {
      result = { kind: 'water_shore', x: p.x, y: p.y - 16, prompt: '[E] Recoger agua sin purificar' };
    }

    return result;
  }

  private findDoorById(id: string | undefined): DoorObj | null {
    if (!id) return null;
    for (const b of this.world.buildings) {
      for (const d of b.doors) {
        if (d.id === id) return d;
      }
    }
    return null;
  }

  private bashDoorByZombie(z: Zombie, door: DoorObj, dt: number): void {
    const cx = door.x + door.w * 0.5;
    const cy = door.y + door.h * 0.5;
    z.angle = Math.atan2(cy - z.y, cx - z.x);
    z.bashTimer = (z.bashTimer ?? 0.35) - dt;
    if (z.bashTimer > 0) return;
    z.bashTimer = 0.85;

    const maxHp = getDoorMaxHp(door);
    door.maxHp = maxHp;
    if (door.hp === undefined || door.hp <= 0) door.hp = maxHp;
    const dmg = getDoorBashDamage(door, z.kind);
    door.hp = Math.max(0, door.hp - dmg);
    door.bashFlash = 0.16;

    this.spawnParticles(cx, cy, '#92400E', 7);
    const doorDist = Math.hypot(cx - this.player.x, cy - this.player.y);
    if (doorDist < 920) {
      this.sound.playSpatial('wood_bash', cx, cy, this.player.x, this.player.y, this.player.angle);
      if (doorDist < 420) {
        this.trauma = Math.min(1, this.trauma + 0.14);
        this.player.stress = Math.min(100, this.player.stress + 2.5);
      }
    }
    this.emitNoise(cx, cy, 220, 'door_bash', '#D97706');

    if (door.hp <= 0) {
      door.broken = true;
      door.open = true;
      door.locked = false;
      door.welded = false;
      this.spawnParticles(cx, cy, '#B45309', 16);
      this.spawnText(cx, cy - 18, '¡Puerta rota!', '#DC2626');
      if (doorDist < 1100) {
        this.sound.play('door_break');
        if (doorDist < 560) {
          this.trauma = Math.min(1, this.trauma + 0.55);
          if (this.stingerCooldown <= 0) {
            this.sound.play('stinger');
            this.stingerCooldown = 14;
          }
        }
      }
      this.emitNoise(cx, cy, 340, 'door_break', '#F97316');
      z.targetDoorId = undefined;
      z.state = z.attractTimer > 0 ? 'alert' : 'investigating';
    }
  }

  private moveZombieToward(z: Zombie, tx: number, ty: number, speed: number, dt: number): boolean {
    const step = findDoorwayStep(z.x, z.y, tx, ty, this.world.buildings);
    const goalX = step ? step.cx : tx;
    const goalY = step ? step.cy : ty;
    const ang = Math.atan2(goalY - z.y, goalX - z.x);
    z.angle = ang;

    // If steering toward a closed door and within bashing reach, start bashing instead of sliding/clipping!
    if (step && !step.door.open && !step.door.broken) {
      const distDoor = Math.hypot(step.cx - z.x, step.cy - z.y);
      if (distDoor <= z.radius + 36) {
        z.state = 'bashing';
        z.targetDoorId = step.door.id;
        z.bashTimer = Math.min(z.bashTimer ?? 0.35, 0.35);
        return false;
      }
    }

    const moved = this.moveWithCollisions(z, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
    if (!moved && step && !step.door.open && !step.door.broken && Math.hypot(step.cx - z.x, step.cy - z.y) <= z.radius + 54) {
      z.state = 'bashing';
      z.targetDoorId = step.door.id;
      z.bashTimer = Math.min(z.bashTimer ?? 0.35, 0.35);
    }
    return moved;
  }

  private updateZombies(dt: number): void {
    const p = this.player;
    const isNight = Math.sin((this.timeOfDay - 0.25) * Math.PI * 2) < -0.15;
    const activeSlot = p.hotbar[p.selectedHotbar];
    const hasFlashlightOn = p.flashlightOn && activeSlot?.itemId === 'flashlight' && p.flashlightBattery > 0;
    const hasFlame = p.lighterLitTimer > 0;
    let activeAttackers = 0;

    for (let i = this.world.zombies.length - 1; i >= 0; i--) {
      const z = this.world.zombies[i];
      if (z.state === 'ko') {
        z.deathTimer = Math.min(1, (z.deathTimer ?? 0) + dt * 1.45);
        z.koTimer -= dt;
        if (z.koTimer <= 0) {
          this.world.zombies.splice(i, 1);
        }
        continue;
      }

      const distToPlayer = Math.hypot(z.x - p.x, z.y - p.y);
      if (distToPlayer > 1650) continue;

      z.hitFlash = Math.max(0, z.hitFlash - dt);
      if (z.attackCooldown > 0) z.attackCooldown -= dt;
      if (z.attractTimer > 0) {
        z.attractTimer = Math.max(0, z.attractTimer - dt);
        if (z.attractTimer <= 0) {
          z.noisePriority = 0;
          if (z.state === 'alert') {
            z.state = 'investigating';
            z.lastKnownX = z.attractX;
            z.lastKnownY = z.attractY;
            z.investigateTimer = 3.5;
          }
        }
      }

      // Slow & damage from barbed barricades / trenches / shallow water
      let speedMod = 1.0;
      const zWater = getWaterStateAt(z.x, z.y, this.world.waterBodies, this.world.bridges);
      if (zWater === 'shallow' || zWater === 'ford') speedMod = 0.48;
      for (const s of this.structures) {
        if (s.kind !== 'barbed' && s.kind !== 'trench') continue;
        if (this.circleRect(z.x, z.y, z.radius, s.x, s.y, s.w, s.h)) {
          speedMod = Math.min(speedMod, 0.35);
          if (s.kind === 'barbed') {
            z.hp -= 14 * dt;
            if (z.hp <= 0) this.damageZombie(z, 5, 0, 0);
          }
          break;
        }
      }
      if (z.hp <= 0) continue;

      if (z.state === 'windup') {
        z.stateTimer -= dt;
        if (z.stateTimer <= 0) {
          if (distToPlayer <= z.radius + p.radius + 24 && p.z < 0.72) {
            p.hp = Math.max(0, p.hp - z.damage);
            p.hitFlash = 0.16;
            p.stress = Math.min(100, p.stress + 5);
            if (!p.bleeding && Math.random() < (z.kind === 'mutant' ? 0.35 : 0.16)) {
              p.bleeding = true;
              this.showToast('¡Estás sangrando! Usa Vendaje, Tela o Aguja e hilo.');
            }
            this.trauma = Math.min(1, this.trauma + 0.35);
            this.sound.play('hurt');
            this.spawnParticles(p.x, p.y, '#EF4444', 8);
            this.spawnText(p.x, p.y - 24, `-${z.damage} HP`, '#EF4444');
          }
          z.state = 'recover';
          z.stateTimer = 0.55;
        }
        continue;
      }

      const maxVisionWithStealth =
        computeZombieVisionRange(isNight, hasFlashlightOn, hasFlame, z.kind) *
        (this.inStealthBush ? 0.44 : 1.0) *
        (p.isCrouching ? 0.56 : 1.0);
      const seesPlayer =
        distToPlayer <= maxVisionWithStealth &&
        canZombieSeePlayer(z, p, isNight, hasFlashlightOn, hasFlame, this.world.buildings);

      if (z.state === 'recover') {
        z.stateTimer -= dt;
        if (z.stateTimer <= 0) {
          if (seesPlayer) {
            z.state = 'chase';
            z.lastKnownX = p.x;
            z.lastKnownY = p.y;
            z.investigateTimer = 4.2;
          } else if (z.attractTimer > 0 && z.attractX !== undefined && z.attractY !== undefined) {
            z.state = 'alert';
          } else if (z.lastKnownX !== undefined && z.lastKnownY !== undefined) {
            z.state = 'investigating';
            z.investigateTimer = 4.0;
          } else {
            z.state = 'patrol';
          }
        }
        continue;
      }

      const priorityLure =
        z.attractTimer > 0 &&
        z.attractX !== undefined &&
        z.attractY !== undefined &&
        (z.noisePriority ?? 0) >= 3 &&
        distToPlayer > 95;

      // Active door bashing state
      if (z.state === 'bashing') {
        const door = this.findDoorById(z.targetDoorId);
        if (!door || door.open || door.broken) {
          z.targetDoorId = undefined;
          z.state = seesPlayer ? 'chase' : z.attractTimer > 0 ? 'alert' : 'investigating';
        } else if (seesPlayer && distToPlayer < 85 && hasBuildingLineOfSight(z.x, z.y, p.x, p.y, this.world.buildings)) {
          z.targetDoorId = undefined;
          z.state = 'chase';
          z.lastKnownX = p.x;
          z.lastKnownY = p.y;
        } else {
          const distDoor = Math.hypot(door.x + door.w * 0.5 - z.x, door.y + door.h * 0.5 - z.y);
          if (distDoor > z.radius + 58) {
            z.targetDoorId = undefined;
            z.state = z.attractTimer > 0 ? 'alert' : 'investigating';
          } else {
            this.bashDoorByZombie(z, door, dt);
            z.walkPhase += dt * 4;
            continue;
          }
        }
      }

      // 1) High-priority noise beacon (phone / alarm) pulls zombies even out of buildings
      if (priorityLure) {
        z.state = 'alert';
        const dLure = Math.hypot(z.attractX! - z.x, z.attractY! - z.y);
        if (dLure > 30) {
          const spd = z.speed * 0.94 * speedMod;
          this.moveZombieToward(z, z.attractX!, z.attractY!, spd, dt);
          z.walkPhase += dt * 6.5;
        } else {
          z.angle += Math.sin(this.elapsed * 3 + z.x) * dt * 1.4;
        }
        continue;
      }

      // 2) Direct real vision / Line of Sight
      if (seesPlayer) {
        if (z.state !== 'chase' && distToPlayer < 260) {
          if (this.stingerCooldown <= 0) {
            this.sound.play('stinger');
            this.stingerCooldown = 16;
            this.trauma = Math.min(1, this.trauma + 0.28);
          } else if (this.groanCooldown <= 0) {
            this.sound.playSpatial('zombie_groan', z.x, z.y, p.x, p.y, p.angle);
            this.groanCooldown = 3.5;
          }
        }
        z.state = 'chase';
        z.lastKnownX = p.x;
        z.lastKnownY = p.y;
        z.investigateTimer = 4.2;
      } else if (z.state === 'chase') {
        // Trail lost! Go inspect lastKnownX/Y instead of omnisciently tracking player
        z.state = 'investigating';
        z.investigateTimer = 4.2;
      }

      // 3) Chase visible player
      if (z.state === 'chase') {
        if (distToPlayer <= z.radius + p.radius + 14 && hasBuildingLineOfSight(z.x, z.y, p.x, p.y, this.world.buildings)) {
          z.angle = Math.atan2(p.y - z.y, p.x - z.x);
          if (z.attackCooldown <= 0 && activeAttackers < 4) {
            activeAttackers++;
            z.state = 'windup';
            z.stateTimer = z.kind === 'mutant' ? 0.45 : 0.34;
            z.attackCooldown = 1.1;
          }
        } else {
          const spd = z.speed * (isNight ? 1.12 : 1) * speedMod;
          const moved = this.moveZombieToward(z, p.x, p.y, spd, dt);
          if (!moved && z.state === 'chase') {
            this.tryZombieAttackStructure(z, dt);
          }
          z.walkPhase += dt * 7;
        }
        continue;
      }

      // 4) Respond to heard noise (alert)
      if (z.state === 'alert' && z.attractTimer > 0 && z.attractX !== undefined && z.attractY !== undefined) {
        const dLure = Math.hypot(z.attractX - z.x, z.attractY - z.y);
        if (dLure > 28) {
          const spd = z.speed * 0.88 * speedMod;
          const moved = this.moveZombieToward(z, z.attractX, z.attractY, spd, dt);
          if (!moved && z.state === 'alert') {
            this.tryZombieAttackStructure(z, dt);
          }
          z.walkPhase += dt * 6;
        } else {
          z.state = 'investigating';
          z.lastKnownX = z.attractX;
          z.lastKnownY = z.attractY;
          z.investigateTimer = 3.2;
        }
        continue;
      }

      // 5) Investigate last known position after losing sight or reaching a noise
      if (z.state === 'investigating') {
        const lx = z.lastKnownX;
        const ly = z.lastKnownY;
        if (lx !== undefined && ly !== undefined) {
          const dLast = Math.hypot(lx - z.x, ly - z.y);
          if (dLast > 30) {
            const spd = z.speed * 0.72 * speedMod;
            const moved = this.moveZombieToward(z, lx, ly, spd, dt);
            z.walkPhase += dt * 5;
            if (!moved && z.state === 'investigating') {
              z.investigateTimer = (z.investigateTimer ?? 3.5) - dt * 1.4;
            } else {
              continue;
            }
          }
        }
        z.investigateTimer = (z.investigateTimer ?? 3.5) - dt;
        z.angle += Math.sin(this.elapsed * 2.5 + i) * dt * 1.6;
        if (z.investigateTimer <= 0) {
          z.state = 'patrol';
          z.lastKnownX = undefined;
          z.lastKnownY = undefined;
          z.patrolTimer = 1.2 + Math.random() * 2.0;
        }
        continue;
      }

      // 6) Calm patrol
      z.patrolTimer -= dt;
      if (z.patrolTimer <= 0) {
        z.patrolTimer = 1.5 + Math.random() * 2.5;
        z.patrolAngle = Math.random() * Math.PI * 2;
      }
      z.angle = z.patrolAngle;
      this.moveWithCollisions(z, Math.cos(z.patrolAngle) * 28 * dt, Math.sin(z.patrolAngle) * 28 * dt);
      z.walkPhase += dt * 2.5;
    }
  }

  private tryZombieAttackStructure(z: Zombie, dt: number): void {
    for (let i = this.structures.length - 1; i >= 0; i--) {
      const s = this.structures[i];
      if (s.kind !== 'fence' && s.kind !== 'wall' && s.kind !== 'brick_wall' && s.kind !== 'wire_fence' && s.kind !== 'barbed' && (s.kind !== 'wood_door' || s.isOpen) && (s.kind !== 'metal_gate' || s.isOpen)) continue;
      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.5;
      if (Math.hypot(cx - z.x, cy - z.y) < 62) {
        s.hp -= z.damage * 0.9 * dt;
        if (s.hp <= 0) {
          this.structures.splice(i, 1);
          this.spawnParticles(cx, cy, '#92400E', 10);
        }
        break;
      }
    }
  }

  private moveSurvivorToward(s: Survivor, tx: number, ty: number, speed: number, dt: number): boolean {
    // 1. Proactively open ANY closed non-welded door right beside the survivor (interior or exterior)
    for (const b of this.world.buildings) {
      if (s.x < b.x - 90 || s.x > b.x + b.w + 90 || s.y < b.y - 90 || s.y > b.y + b.h + 90) continue;
      for (const d of b.doors) {
        if (d.open || d.broken || d.welded) continue;
        const dcx = d.x + d.w * 0.5;
        const dcy = d.y + d.h * 0.5;
        if (Math.hypot(dcx - s.x, dcy - s.y) <= s.radius + 52) {
          d.open = true;
          d.locked = false;
          if (Math.hypot(s.x - this.player.x, s.y - this.player.y) < 680) {
            this.sound.play('door');
          }
        }
      }
    }

    // 2. Check if currently inside a building and needing to exit outside
    const insideB = this.world.buildings.find((b) => isInsideBuilding(s.x, s.y, b));
    const targetB = this.world.buildings.find((b) => isInsideBuilding(tx, ty, b));
    let goalX = tx;
    let goalY = ty;

    if (insideB && targetB !== insideB) {
      // Reuse committed exit doorway while inside the same building so the NPC never oscillates
      let exitDoor =
        s.exitBuildingId === insideB.id && s.exitDoorId
          ? insideB.doors.find((d) => d.id === s.exitDoorId && !d.welded)
          : undefined;

      if (!exitDoor) {
        const step = findDoorwayStep(s.x, s.y, tx, ty, this.world.buildings, true);
        if (step && step.building === insideB) {
          exitDoor = step.door;
          s.exitBuildingId = insideB.id;
          s.exitDoorId = exitDoor.id;
          s.exitDoorX = step.outsideX;
          s.exitDoorY = step.outsideY;
        }
      }

      if (exitDoor) {
        const dcx = exitDoor.x + exitDoor.w * 0.5;
        const dcy = exitDoor.y + exitDoor.h * 0.5;
        const outX = s.exitDoorX ?? exitDoor.outsideX ?? dcx;
        const outY = s.exitDoorY ?? exitDoor.outsideY ?? dcy;

        // Open the targeted door as soon as we approach it
        if (!exitDoor.open && !exitDoor.broken && !exitDoor.welded && Math.hypot(dcx - s.x, dcy - s.y) <= s.radius + 58) {
          exitDoor.open = true;
          exitDoor.locked = false;
          if (Math.hypot(s.x - this.player.x, s.y - this.player.y) < 680) {
            this.sound.play('door');
          }
        }

        // If we committed to an interior partition door and we've crossed onto the side closer to the target, advance to the exterior door!
        if (!exitDoor.isExterior) {
          const distCenter = Math.hypot(dcx - s.x, dcy - s.y);
          if (distCenter < 22) {
            s.exitDoorId = undefined;
          }
          const nearOut = Math.hypot(outX - s.x, outY - s.y);
          if (nearOut < distCenter + 8 && distCenter < 48) {
            s.exitDoorId = undefined;
          }
        }

        // First align with doorway center; once close to the threshold, push all the way past the outer wall!
        const distToCenter = Math.hypot(dcx - s.x, dcy - s.y);
        if (distToCenter > 26) {
          goalX = dcx;
          goalY = dcy;
        } else {
          goalX = outX;
          goalY = outY;
        }
      }
    } else if (s.exitBuildingId) {
      // Push just past the exterior exit waypoint before resuming normal pathing
      if (s.exitDoorX !== undefined && s.exitDoorY !== undefined && Math.hypot(s.exitDoorX - s.x, s.exitDoorY - s.y) > 22 && (!insideB || insideB.id === s.exitBuildingId)) {
        goalX = s.exitDoorX;
        goalY = s.exitDoorY;
      } else {
        s.exitBuildingId = undefined;
        s.exitDoorId = undefined;
        s.exitDoorX = undefined;
        s.exitDoorY = undefined;
      }
    } else {
      const step = findDoorwayStep(s.x, s.y, tx, ty, this.world.buildings, false);
      if (step) {
        if (!step.door.open && !step.door.broken && !step.door.welded && Math.hypot(step.cx - s.x, step.cy - s.y) <= s.radius + 54) {
          step.door.open = true;
          step.door.locked = false;
        }
        goalX = step.cx;
        goalY = step.cy;
      }
    }

    // 3. Move toward waypoint with perpendicular wall-slide stuck recovery
    const prevX = s.x;
    const prevY = s.y;
    let ang = Math.atan2(goalY - s.y, goalX - s.x);
    s.angle = ang;

    let moved = this.moveWithCollisions(s, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
    const stepDist = Math.hypot(s.x - prevX, s.y - prevY);

    if (stepDist < speed * dt * 0.28) {
      s.stuckTimer = (s.stuckTimer ?? 0) + dt;
      if (s.stuckTimer > 0.14) {
        if (!s.slideDir) s.slideDir = 1;
        // Slide perpendicular along wall/furniture frame to clear corner snags
        const slideAng = ang + (Math.PI * 0.5) * s.slideDir;
        moved = this.moveWithCollisions(s, Math.cos(slideAng) * speed * 0.9 * dt, Math.sin(slideAng) * speed * 0.9 * dt) || moved;
      }
      if (s.stuckTimer > 0.55) {
        s.slideDir = (s.slideDir ?? 1) * -1;
        s.stuckTimer = 0.16;
        // Re-evaluate door selection if jammed against an interior wall/partition
        s.exitDoorId = undefined;
        s.exitBuildingId = undefined;
      }
    } else {
      s.stuckTimer = Math.max(0, (s.stuckTimer ?? 0) - dt * 2);
    }

    s.lastX = prevX;
    s.lastY = prevY;
    if (moved) s.walkPhase += dt * 6.5;
    return moved;
  }

  private updateSurvivors(dt: number): void {
    const p = this.player;
    for (const s of this.world.survivors) {
      if (s.replyTimer && s.replyTimer > 0) {
        s.replyTimer = Math.max(0, s.replyTimer - dt);
      }
      if (!s.recruited) continue;
      if (s.attackCooldown > 0) s.attackCooldown -= dt;
      if (s.swingTimer && s.swingTimer > 0) s.swingTimer = Math.max(0, s.swingTimer - dt);

      // Update home to nearest player campfire/chest if far from base
      const homeX = s.homeX ?? this.baseX;
      const homeY = s.homeY ?? this.baseY;

      // Nearest visible zombie threat
      let targetZ: Zombie | null = null;
      let bestDist = s.aiOrder === 'attack' ? 540 : 320;
      for (const z of this.world.zombies) {
        if (z.state === 'ko') continue;
        const d = Math.hypot(z.x - s.x, z.y - s.y);
        if (d < bestDist && hasBuildingLineOfSight(s.x, s.y, z.x, z.y, this.world.buildings)) {
          bestDist = d;
          targetZ = z;
        }
      }

      if (s.aiOrder === 'follow') {
        const dPlayer = Math.hypot(p.x - s.x, p.y - s.y);
        if (dPlayer > 88) {
          this.moveSurvivorToward(s, p.x, p.y, 178, dt);
        }
        s.taskState = 'idle';
      } else if (s.aiOrder === 'attack' && targetZ) {
        if (bestDist > 130) {
          this.moveSurvivorToward(s, targetZ.x, targetZ.y, 155, dt);
        }
        s.taskState = 'patrol';
      } else if (s.aiOrder === 'work' || (s.aiOrder === 'defend' && s.role !== 'Centinela')) {
        // Real autonomous job execution by role!
        if (s.role === 'Recolector') {
          if (s.carryingWood) {
            const chest = this.structures.find((st) => st.kind === 'chest');
            const dropX = chest ? chest.x + chest.w * 0.5 : homeX;
            const dropY = chest ? chest.y + chest.h * 0.5 : homeY;
            if (Math.hypot(dropX - s.x, dropY - s.y) > 58) {
              this.moveSurvivorToward(s, dropX, dropY, 138, dt);
              s.taskState = 'return_base';
            } else {
              s.carryingWood = 0;
              this.communityWoodStored += 2;
              addItemToInventory(this.player, 'wood_logs', 1);
              this.spawnText(s.x, s.y - 30, '+2 Madera (Base)', '#34D399');
              s.taskState = 'idle';
            }
          } else {
            let tree = s.targetPropId
              ? this.world.props.find((pr) => pr.id === s.targetPropId && !pr.depleted && (pr.kind === 'tree' || pr.kind === 'pine'))
              : undefined;
            if (!tree) {
              let bestTD = 720;
              for (const pr of this.world.props) {
                if (pr.depleted || (pr.kind !== 'tree' && pr.kind !== 'pine')) continue;
                const td = Math.hypot(pr.x - homeX, pr.y - homeY);
                if (td < bestTD) {
                  bestTD = td;
                  tree = pr;
                }
              }
              s.targetPropId = tree?.id;
            }
            if (tree) {
              const dTree = Math.hypot(tree.x - s.x, tree.y - s.y);
              if (dTree > tree.radius + 32) {
                this.moveSurvivorToward(s, tree.x, tree.y, 132, dt);
                s.taskState = 'move_tree';
              } else {
                s.angle = Math.atan2(tree.y - s.y, tree.x - s.x);
                s.taskState = 'chop';
                s.workTimer -= dt;
                if (s.workTimer <= 0) {
                  s.workTimer = 1.65;
                  s.swingTimer = 0.25;
                  tree.hp -= 28;
                  tree.hitFlash = 0.14;
                  this.spawnParticles(tree.x, tree.y, '#854D0E', 6);
                  if (tree.hp <= 0) {
                    tree.depleted = true;
                    s.carryingWood = 2;
                    s.targetPropId = undefined;
                    this.spawnParticles(tree.x, tree.y, '#4ADE80', 10);
                    this.spawnText(tree.x, tree.y - 24, '¡Tronco!', '#FACC15');
                  }
                }
              }
            } else {
              // No nearby tree: patrol home gently
              if (Math.hypot(homeX - s.x, homeY - s.y) > 150) this.moveSurvivorToward(s, homeX, homeY, 120, dt);
            }
          }
        } else if (s.role === 'Constructor') {
          const dmgDoor = this.world.buildings
            .flatMap((b) => b.doors)
            .find((d) => (d.broken || (d.hp !== undefined && d.hp < getDoorMaxHp(d))) && Math.hypot(d.x - homeX, d.y - homeY) < 700);
          const dmgStruct = this.structures.find((st) => st.hp < st.maxHp && Math.hypot(st.x - homeX, st.y - homeY) < 700);
          if (dmgStruct) {
            const tx = dmgStruct.x + dmgStruct.w * 0.5;
            const ty = dmgStruct.y + dmgStruct.h * 0.5;
            if (Math.hypot(tx - s.x, ty - s.y) > 64) {
              this.moveSurvivorToward(s, tx, ty, 136, dt);
              s.taskState = 'repair';
            } else {
              s.workTimer -= dt;
              if (s.workTimer <= 0) {
                s.workTimer = 1.8;
                s.swingTimer = 0.25;
                dmgStruct.hp = Math.min(dmgStruct.maxHp, dmgStruct.hp + 40);
                this.spawnParticles(tx, ty, '#60A5FA', 6);
                this.spawnText(s.x, s.y - 28, 'Reparado', '#60A5FA');
              }
            }
          } else if (dmgDoor) {
            const tx = dmgDoor.x + dmgDoor.w * 0.5;
            const ty = dmgDoor.y + dmgDoor.h * 0.5;
            if (Math.hypot(tx - s.x, ty - s.y) > 58) {
              this.moveSurvivorToward(s, tx, ty, 136, dt);
              s.taskState = 'repair';
            } else {
              s.workTimer -= dt;
              if (s.workTimer <= 0) {
                s.workTimer = 2.0;
                s.swingTimer = 0.25;
                const maxHp = getDoorMaxHp(dmgDoor);
                dmgDoor.maxHp = maxHp;
                dmgDoor.hp = Math.min(maxHp, (dmgDoor.broken ? 0 : dmgDoor.hp ?? maxHp) + 45);
                if (dmgDoor.hp >= maxHp * 0.5) dmgDoor.broken = false;
                this.spawnText(tx, ty - 18, 'Puerta reforzada', '#60A5FA');
              }
            }
          } else if (Math.hypot(homeX - s.x, homeY - s.y) > 165) {
            this.moveSurvivorToward(s, homeX, homeY, 122, dt);
          } else {
            s.workTimer -= dt;
            if (s.workTimer <= 0) {
              s.workTimer = 32;
              addItemToInventory(this.player, 'wood_planks', 1);
            }
          }
        }
      } else {
        // Centinela perimeter patrol around settlement
        s.patrolTimer = (s.patrolTimer ?? 0) - dt;
        if (s.patrolTimer <= 0) {
          s.patrolTimer = 3.2;
          s.patrolAngle = ((s.patrolAngle ?? 0) + 1.15) % (Math.PI * 2);
        }
        const px = homeX + Math.cos(s.patrolAngle ?? 0) * 145;
        const py = homeY + Math.sin(s.patrolAngle ?? 0) * 145;
        if (Math.hypot(px - s.x, py - s.y) > 26) {
          this.moveSurvivorToward(s, px, py, 126, dt);
        }
        s.taskState = 'patrol';
      }

      // Self-defense shooting against visible nearby zombies
      if (targetZ && s.attackCooldown <= 0) {
        const ang = Math.atan2(targetZ.y - s.y, targetZ.x - s.x);
        s.angle = ang;
        s.attackCooldown = s.role === 'Centinela' ? 0.95 : 1.35;
        this.projectiles.push({
          id: this.nextId('sproj'),
          x: s.x,
          y: s.y,
          vx: Math.cos(ang) * 560,
          vy: Math.sin(ang) * 560,
          damage: s.role === 'Centinela' ? 34 : 20,
          life: 0.72,
          maxLife: 0.72,
          kind: 'arrow',
          fromPlayer: true,
        });
      }
    }
  }

  private triggerPhoneDistraction(px: number, py: number): void {
    this.sound.play('ring');
    this.spawnParticles(px, py, '#38BDF8', 8);
    this.spawnText(px, py - 24, '♪ RIIIING!', '#38BDF8');
    this.emitNoise(px, py, 600, 'phone', '#38BDF8');
    this.registerNoiseBeacon(px, py, 600, 'phone', '#38BDF8', 1.4, 4);
  }

  private triggerMolotovBlast(px: number, py: number): void {
    this.sound.play('fire');
    this.spawnParticles(px, py, '#F97316', 18);
    this.world.obstacles.push({
      id: this.nextId('fire'),
      kind: 'fire_patch',
      x: px - 27,
      y: py - 27,
      w: 54,
      h: 54,
      hp: 999,
      maxHp: 999,
      solid: false,
      resolved: false,
      discovered: true,
      life: 16,
      zoneId: getZoneAt(this.world.zones, px, py).id,
    });
    for (const z of this.world.zombies) {
      if (z.state !== 'ko' && Math.hypot(z.x - px, z.y - py) < 92) {
        this.damageZombie(z, 65, 0, 0);
      }
    }
  }

  private updateSoundWaves(dt: number): void {
    for (let i = this.soundWaves.length - 1; i >= 0; i--) {
      const sw = this.soundWaves[i];
      sw.life -= dt;
      const progress = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = 16 + (sw.maxRadius - 16) * progress;
      if (sw.life <= 0) {
        this.soundWaves.splice(i, 1);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const prevX = pr.x;
      const prevY = pr.y;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.kind === 'phone' || pr.kind === 'molotov') {
        pr.rot = (pr.rot ?? 0) + dt * 14;
      }

      if (pr.kind === 'match') {
        for (const obs of this.world.obstacles) {
          if (!obs.resolved && obs.kind === 'gas_puddle' && this.circleRect(pr.x, pr.y, 12, obs.x, obs.y, obs.w, obs.h)) {
            obs.kind = 'fire_patch';
            obs.life = 16;
            this.sound.play('fire');
            this.spawnParticles(pr.x, pr.y, '#F97316', 12);
            pr.life = 0;
            break;
          }
        }
      }

      let blockedByWall = false;
      for (const b of this.world.buildings) {
        if (pr.x < b.x - 20 || pr.x > b.x + b.w + 20 || pr.y < b.y - 20 || pr.y > b.y + b.h + 20) continue;
        for (const w of b.walls) {
          if (this.circleRect(pr.x, pr.y, 5, w.x, w.y, w.w, w.h)) {
            blockedByWall = true;
            break;
          }
        }
        if (!blockedByWall) {
          for (const d of b.doors) {
            if (!d.open && !d.broken && this.circleRect(pr.x, pr.y, 5, d.x, d.y, d.w, d.h)) {
              blockedByWall = true;
              break;
            }
          }
        }
        if (blockedByWall) break;
      }

      if (blockedByWall) {
        if (pr.kind === 'phone') this.triggerPhoneDistraction(prevX, prevY);
        else if (pr.kind === 'molotov') this.triggerMolotovBlast(prevX, prevY);
        else this.spawnParticles(prevX, prevY, '#CBD5E1', 5);
        this.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (const z of this.world.zombies) {
        if (z.state === 'ko') continue;
        if (Math.hypot(z.x - pr.x, z.y - pr.y) <= z.radius + 8) {
          if (pr.kind === 'phone') {
            this.damageZombie(z, pr.damage, Math.atan2(pr.vy, pr.vx), 0);
            if (z.hp > 0) {
              z.state = 'recover';
              z.stateTimer = 1.4;
              this.spawnText(z.x, z.y - 36, '¡Aturdido!', '#FACC15');
            }
            this.triggerPhoneDistraction(pr.x, pr.y);
            hit = true;
            break;
          } else if (pr.kind === 'molotov') {
            this.triggerMolotovBlast(pr.x, pr.y);
            hit = true;
            break;
          } else {
            this.damageZombie(z, pr.damage, Math.atan2(pr.vy, pr.vx), pr.kind === 'arrow' ? 3 : 2);
            if (!pr.piercing) {
              hit = true;
              break;
            }
            pr.piercing = false;
          }
        }
      }

      if (!hit && pr.life <= 0) {
        if (pr.kind === 'phone') this.triggerPhoneDistraction(pr.x, pr.y);
        else if (pr.kind === 'molotov') this.triggerMolotovBlast(pr.x, pr.y);
      }

      if (hit || pr.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateBuildingRoofs(dt: number): void {
    const p = this.player;
    for (const b of this.world.buildings) {
      if (Math.abs(b.x + b.w * 0.5 - p.x) > 1200 || Math.abs(b.y + b.h * 0.5 - p.y) > 950) continue;
      const inside = p.x > b.x + 8 && p.x < b.x + b.w - 8 && p.y > b.y + 8 && p.y < b.y + b.h - 8;
      const target = inside ? 0.05 : 1.0;
      b.roofAlpha += (target - b.roofAlpha) * Math.min(1, dt * 10);
      for (const d of b.doors) {
        if (d.bashFlash && d.bashFlash > 0) {
          d.bashFlash = Math.max(0, d.bashFlash - dt);
        }
      }
    }
    for (const s of this.structures) {
      if (s.kind !== 'roof') continue;
      const inside = p.x > s.x && p.x < s.x + s.w && p.y > s.y && p.y < s.y + s.h;
      const target = inside ? 0.14 : 1.0;
      s.roofAlpha = (s.roofAlpha ?? 1.0) + (target - (s.roofAlpha ?? 1.0)) * Math.min(1, dt * 10);
    }
  }

  private moveWithCollisions(ent: { x: number; y: number; radius: number }, dx: number, dy: number): boolean {
    const isPlayer = ent === this.player;
    const entZ = isPlayer ? this.player.z : 0;
    const entH = isPlayer ? this.player.colliderHeight : PLAYER_STAND_HEIGHT;

    const tryMove = (nx: number, ny: number): boolean => {
      // Deep water blocks players, zombies, and NPCs outside bridges/fords
      if (getWaterStateAt(nx, ny, this.world.waterBodies, this.world.bridges) === 'deep') {
        return false;
      }
      // Elevated climbable platforms block entities whose feet are below ledge height (zombies cannot jump!)
      if (isBlockedByPlatformSide(nx, ny, ent.radius, entZ, this.world.platforms)) {
        return false;
      }
      // Crouch-only low passages & broken low-crouch wall lintels block standing entities
      if (isBlockedByLowPassage(nx, ny, ent.radius, entH, entZ, this.world.lowPassages, this.world.breakableWalls)) {
        return false;
      }
      // Intact breakable walls block until smashed with sledgehammer/hammer/pickaxe
      if (isBlockedByBreakableWall(nx, ny, ent.radius, this.world.breakableWalls)) {
        return false;
      }
      for (const b of this.world.buildings) {
        if (isBlockedByBuildingWall3D(nx, ny, ent.radius, entZ, entH, b)) {
          return false;
        }
      }
      for (const s of this.structures) {
        const solid =
          s.kind === 'fence' ||
          s.kind === 'wall' ||
          s.kind === 'brick_wall' ||
          s.kind === 'wire_fence' ||
          s.kind === 'chest' ||
          s.kind === 'lantern' ||
          s.kind === 'barbed' ||
          ((s.kind === 'wood_door' || s.kind === 'metal_gate') && !s.isOpen);
        if (!solid) continue;
        if (nx < s.x - 32 || nx > s.x + s.w + 32 || ny < s.y - 32 || ny > s.y + s.h + 32) continue;
        if (this.circleRect(nx, ny, ent.radius, s.x, s.y, s.w, s.h)) return false;
      }
      for (const o of this.world.obstacles) {
        if (o.resolved || !o.solid) continue;
        if (nx < o.x - 32 || nx > o.x + o.w + 32 || ny < o.y - 32 || ny > o.y + o.h + 32) continue;
        if (this.circleRect(nx, ny, ent.radius, o.x, o.y, o.w, o.h)) return false;
      }
      for (const prop of this.world.props) {
        if (prop.depleted) continue;
        if (Math.abs(nx - prop.x) > 54 || Math.abs(ny - prop.y) > 54) continue;
        if (Math.hypot(nx - prop.x, ny - prop.y) < ent.radius + prop.radius * 0.72) return false;
      }
      return true;
    };

    // Sub-step movement in <= 6px increments (less than half the thinnest 14px wall)
    // to prevent high-speed, knockback, or frame-lag tunneling through solid walls & closed doors.
    const maxStep = 6;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / maxStep));
    const sx = dx / steps;
    const sy = dy / steps;
    let moved = false;

    for (let i = 0; i < steps; i++) {
      if (sx !== 0 && tryMove(ent.x + sx, ent.y)) {
        ent.x += sx;
        moved = true;
      }
      if (sy !== 0 && tryMove(ent.x, ent.y + sy)) {
        ent.y += sy;
        moved = true;
      }
      // Guarantee no entity can remain lodged inside any exterior/interior wall or closed door
      resolveEntityBuildingCollisions(ent, this.world.buildings);
    }
    return moved;
  }

  private circleRect(cx: number, cy: number, cr: number, rx: number, ry: number, rw: number, rh: number): boolean {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    return (cx - closestX) ** 2 + (cy - closestY) ** 2 < cr * cr;
  }

  private getBuildPreview(): { active: boolean; kind: PlayerStructure['kind']; x: number; y: number; valid: boolean } {
    const p = this.player;
    const slot = p.hotbar[p.selectedHotbar];
    const def = slot ? ITEM_DEFS[slot.itemId] : null;
    if (!def || def.category !== 'structure' || !def.structureType || this.overlay !== 'none') {
      return { active: false, kind: 'fence', x: 0, y: 0, valid: false };
    }
    const aim = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
    const hasMeasure = countItem(p, 'tape_measure') > 0 || countItem(p, 'spirit_level') > 0;
    const maxDist = hasMeasure ? 190 : 132;
    const dist = Math.hypot(aim.x - p.x, aim.y - p.y);
    const clampedDist = Math.min(maxDist, Math.max(46, dist));
    const bx = Math.round((p.x + Math.cos(p.angle) * clampedDist) / 16) * 16;
    const by = Math.round((p.y + Math.sin(p.angle) * clampedDist) / 16) * 16;
    const water = getWaterStateAt(bx, by, this.world.waterBodies, this.world.bridges);
    const overlapsSolid =
      water === 'deep' ||
      this.world.buildings.some((b) => bx > b.x + 4 && bx < b.x + b.w - 4 && by > b.y + 4 && by < b.y + b.h - 4 && def.structureType !== 'roof' && def.structureType !== 'chest' && def.structureType !== 'lantern');
    return { active: true, kind: def.structureType, x: bx, y: by, valid: !overlapsSolid };
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(ang) * spd;
      pt.vy = Math.sin(ang) * spd;
      pt.radius = 3 + Math.random() * 4;
      pt.color = color;
      pt.maxLife = 0.25 + Math.random() * 0.25;
      pt.life = pt.maxLife;
      pt.outline = true;
    }
  }

  private spawnText(x: number, y: number, text: string, color: string): void {
    const ft = this.floatingTexts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % this.floatingTexts.length;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vy = -32;
    ft.text = text;
    ft.color = color;
    ft.maxLife = 0.9;
    ft.life = 0.9;
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      pt.life -= dt;
      if (pt.life <= 0) pt.active = false;
    }
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) ft.active = false;
    }
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 4.2;
  }

  private emitHud(): void {
    const zone = getZoneAt(this.world.zones, this.player.x, this.player.y);
    document.body.dataset.pos = `${Math.round(this.player.x)},${Math.round(this.player.y)}`;
    const macroNames: Record<string, string> = {
      NW: 'Valle Ceniza',
      NE: 'Pinar Sombrío',
      SW: 'Distrito Ferro',
      SE: 'Sector Bastión',
    };
    const interactable = this.phase === 'playing' && this.overlay === 'none' ? this.findNearestInteractable() : null;
    this.onHudSync({
      phase: this.phase,
      overlay: this.overlay,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      stamina: Math.round(this.player.stamina),
      maxStamina: this.player.maxStamina,
      exhausted: this.player.exhausted,
      isCrouching: this.player.isCrouching,
      isSprinting: this.player.isSprinting,
      onGround: this.player.onGround,
      elevationM: Number(this.player.z.toFixed(2)),
      inLowPassage: this.inLowPassage,
      canInteract: Boolean(interactable),
      hunger: Math.round(this.player.hunger),
      thirst: Math.round(this.player.thirst),
      stress: Math.round(this.player.stress),
      bleeding: this.player.bleeding,
      sick: this.player.sick,
      flashlightBattery: Math.round(this.player.flashlightBattery),
      flashlightOn: this.player.flashlightOn,
      toolModeIdx: this.player.toolModeIdx,
      nearFire: this.isNearLitFire(),
      inStealthBush: this.inStealthBush,
      waterState: this.currentWaterState,
      interactPrompt: interactable ? interactable.prompt : null,
      zoomActive: this.player.zoomActive,
      hasBackpack: this.player.hasBackpack,
      selectedHotbar: this.player.selectedHotbar,
      hotbar: this.player.hotbar.map((s) => (s ? { ...s } : null)),
      backpack: this.player.backpack.map((s) => (s ? { ...s } : null)),
      zoneName: zone.name,
      macroName: macroNames[zone.macroId],
      zoneDanger: zone.dangerLevel,
      zoneCleared: zone.cleared,
      zoneKills: zone.zombiesKilled,
      zoneTargetKills: zone.targetKills,
      dayCount: this.dayCount,
      timeOfDay: this.timeOfDay,
      unlockedRecipes: [...this.unlockedRecipes],
      communityWoodStored: this.communityWoodStored,
      survivors: this.world.survivors.map((s) => ({
        id: s.id,
        name: s.name,
        role: s.role,
        recruited: s.recruited,
        aiOrder: s.aiOrder,
        taskState: s.taskState,
      })),
      zones: this.world.zones.map((z) => ({ ...z })),
      stats: { ...this.stats },
      toastMessage: this.toastMessage,
      playerX: this.player.x,
      playerY: this.player.y,
      baseX: this.baseX,
      baseY: this.baseY,
      muted: this.sound.muted,
      cameraMode: this.cameraMode,
    });
  }

  private render(dt: number): void {
    const shakeMag = this.trauma * this.trauma * 12;
    const shakeX = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const interactable = this.phase === 'playing' && this.overlay === 'none' ? this.findNearestInteractable() : null;

    this.scene3d.renderFrame(
      {
        cameraX: this.cameraX,
        cameraY: this.cameraY,
        shakeX,
        shakeY,
        timeOfDay: this.timeOfDay,
        elapsed: this.elapsed,
        strobeActive: this.strobeFlashTimer > 0,
        zones: this.world.zones,
        roads: this.world.roads,
        plazas: this.world.plazas,
        waterBodies: this.world.waterBodies,
        bridges: this.world.bridges,
        flora: this.world.flora,
        campsites: this.world.campsites,
        buildings: this.world.buildings,
        props: this.world.props,
        obstacles: this.world.obstacles,
        platforms: this.world.platforms,
        lowPassages: this.world.lowPassages,
        breakableWalls: this.world.breakableWalls,
        structures: this.structures,
        groundLoot: this.groundLoot,
        zombies: this.world.zombies,
        survivors: this.world.survivors,
        projectiles: this.projectiles,
        soundWaves: this.soundWaves,
        player: this.player,
        showPlayer: this.phase !== 'title',
        inStealthBush: this.inStealthBush,
        particles: this.particles,
        floatingTexts: this.floatingTexts,
        buildPreview: this.getBuildPreview(),
        interactPrompt: interactable ? { text: interactable.prompt, x: interactable.x, y: interactable.y } : null,
      },
      this.world,
      dt
    );

    this.minimapTimer += dt;
    if (this.minimapCanvas && this.phase === 'playing' && this.minimapTimer >= 0.25) {
      this.minimapTimer = 0;
      drawMinimap(
        this.minimapCanvas,
        this.world.zones,
        this.fogGrid,
        this.player.x,
        this.player.y,
        this.baseX,
        this.baseY
      );
    }
  }
}
