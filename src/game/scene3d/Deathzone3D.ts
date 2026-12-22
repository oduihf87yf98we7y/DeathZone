import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BreakableWall,
  Bridge,
  Building,
  Campsite,
  DecorFlora,
  ElevationPlatform,
  GroundLoot,
  LowPassage,
  MicroZoneState,
  PlayerStructure,
  Projectile,
  SoundWave,
  Survivor,
  WaterBody,
  WorldObstacle,
  WorldProp,
  Zombie,
} from '../types';
import { isInsideBuilding, MACRO_REGIONS, WORLD_SIZE } from '../rules';
import { PlazaRect, RoadSegment, WorldData } from '../worldGen';
import { RenderContextState } from '../renderer';
import {
  ACTIVE_RADIUS_M,
  CameraMode,
  FP_PITCH_LIMIT,
  hashRand,
  PLAYER_EYE_CROUCH,
  PLAYER_EYE_STAND,
  SCALE,
  SHADOW_FRUSTUM_M,
  to2dx,
  to2dy,
  toWx,
  toWz,
  Y_DECAL,
  Y_FLOOR,
  Y_GROUND,
  Y_LANE_MARK,
  Y_ROAD,
  Y_SIDEWALK,
} from './constants';
import { createProceduralTextures, TextureBundle } from './textures';
import {
  BreakableWallRig,
  BuildingRig,
  CampsiteRig,
  CharacterRig,
  createBreakableWallRig,
  createBuildingRig,
  createCampsiteRig,
  createLowPassageRig,
  createMaterialLib,
  createObstacleRig,
  createPlatformRig,
  createPlayerRig,
  createStructureRig,
  createSurvivorRig,
  createVehicleRig,
  createViewmodelRig,
  createZombieRig,
  MaterialLib,
  PlatformRig,
  VehicleRig,
  ViewmodelRig,
} from './models';

const _vec3 = new THREE.Vector3();
const _target = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _ndc = new THREE.Vector2();
const _zeroNdc = new THREE.Vector2(0, 0);
const _fwdTmp = new THREE.Vector3();
const _rightTmp = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _skyDay = new THREE.Color(0x4a5054);
const _skyDusk = new THREE.Color(0x3a2324);
const _skyNight = new THREE.Color(0x0b0e14);
const _skyCurr = new THREE.Color();

export type CenterHit =
  | { kind: 'breakable_wall'; id: string; distance: number; point: THREE.Vector3 }
  | { kind: 'zombie'; id: string; distance: number; point: THREE.Vector3 }
  | { kind: 'door'; id: string; buildingId: string; distance: number; point: THREE.Vector3 }
  | { kind: 'prop'; id: string; distance: number; point: THREE.Vector3 };

export class Deathzone3D {
  public readonly container: HTMLElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;

  private textures: TextureBundle;
  private mats: MaterialLib;
  private pmrem: THREE.PMREMGenerator;

  // Lighting & Atmosphere
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private flashlight: THREE.SpotLight;
  private flashlightCone: THREE.Mesh;
  private fog: THREE.FogExp2;
  private streetPointLights: THREE.PointLight[] = [];
  private indoorLampLight: THREE.PointLight;
  private streetlightPositions: THREE.Vector3[] = [];
  private streetlightBulbs: THREE.Mesh[] = [];
  private lightningTimer = 14;
  private lightningFlash = 0;

  // Weather: 3D rain streaks & floating ash particles
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private readonly rainCount = 480;
  private ashPoints: THREE.Points;
  private ashPositions: Float32Array;
  private readonly ashCount = 160;
  private smokePuffs: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; vx: number; vy: number; vz: number }> = [];
  private smokeTimer = 0;

  // Water shader uniforms
  private waterUniforms = { uTime: { value: 0 }, uSkyColor: { value: new THREE.Color(0x1f2a2d) } };

  // World groups
  private staticGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private buildingRigs: BuildingRig[] = [];
  private campsiteRigs: CampsiteRig[] = [];
  private platformRigs = new Map<string, PlatformRig>();
  private lowPassageMeshes = new Map<string, THREE.Group>();
  private breakableWallRigs = new Map<string, BreakableWallRig>();
  private vehicleRigs = new Map<string, VehicleRig>();
  private obstacleMeshes = new Map<string, THREE.Group>();
  private structureMeshes = new Map<string, THREE.Group>();
  private structureKeyCache = new Map<string, string>();
  private zombieRigs = new Map<string, CharacterRig>();
  private survivorRigs = new Map<string, CharacterRig>();
  private lootMeshes = new Map<string, THREE.Mesh>();
  private projMeshes = new Map<string, THREE.Mesh>();
  private waveMeshes: THREE.Mesh[] = [];
  private playerRig: CharacterRig;
  private viewmodel: ViewmodelRig;
  private buildPreviewMesh: THREE.Mesh;
  private particleInst: THREE.InstancedMesh;
  private particleDummy = new THREE.Object3D();

  // Tree/prop tracking for felled trees & gentle wind sway
  private propGroups = new Map<string, THREE.Group>();
  private treeCanopies: Array<{ group: THREE.Group; phase: number }> = [];

  // Mandatory First-Person Camera + Viewmodel sway/bob state
  public cameraMode: CameraMode = 'first';
  public firstPersonYaw = 0;
  public firstPersonPitch = 0;
  private lastCamYaw = 0;
  private lastCamPitch = 0;
  private vmSwayX = 0;
  private vmSwayY = 0;
  private vmBobTime = 0;
  private eyeHeightCurr = PLAYER_EYE_STAND;
  private thirdDist = 17.5;
  private camPosCurr = new THREE.Vector3();
  private camLookCurr = new THREE.Vector3();
  private camInitialized = false;
  private raycaster = new THREE.Raycaster();
  private cullTimer = 0;
  private contextLost = false;
  private lastWorldRef: WorldData | null = null;

  constructor(container: HTMLElement) {
    this.container = container;

    // Detect software WebGL strictly for rendering cost
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const dom = this.renderer.domElement;
    dom.style.display = 'block';
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.dataset.testid = 'game-canvas';
    container.appendChild(dom);

    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x16191f, 0.022);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x16191f);

    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 220);
    this.camera.rotation.order = 'YXZ';

    // Procedural studio environment for PBR metals/glass
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.mats = createMaterialLib(this.textures);

    // Somber overcast sky/ground hemisphere + key directional sun/moon
    this.hemiLight = new THREE.HemisphereLight(0x525d69, 0x24281f, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xc2cbd4, 0.8);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.camera.left = -SHADOW_FRUSTUM_M;
    this.sunLight.shadow.camera.right = SHADOW_FRUSTUM_M;
    this.sunLight.shadow.camera.top = SHADOW_FRUSTUM_M;
    this.sunLight.shadow.camera.bottom = -SHADOW_FRUSTUM_M;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Real dynamic Flashlight SpotLight (hidden & zero intensity until picked up & ON)
    this.flashlight = new THREE.SpotLight(0xfff1cc, 0, 32, Math.PI / 5.2, 0.52, 1.5);
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.bias = -0.0004;
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlight.target);

    const coneGeo = new THREE.ConeGeometry(4.2, 15, 16, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 7.5);
    this.flashlightCone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffe8b0,
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    this.flashlightCone.visible = false;
    this.scene.add(this.flashlightCone);

    // Pool of 3 dynamic streetlight PointLights moved to nearest active poles + 1 flickering indoor ceiling lamp light
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffcf86, 0, 26, 1.45);
      this.scene.add(pl);
      this.streetPointLights.push(pl);
    }
    this.indoorLampLight = new THREE.PointLight(0xd9e0c8, 0, 14, 1.6);
    this.scene.add(this.indoorLampLight);

    // Rain particle streaks
    this.rainPositions = new Float32Array(this.rainCount * 6);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 20;
      const rz = (Math.random() - 0.5) * 44;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.08;
      this.rainPositions[i * 6 + 4] = ry - 0.85;
      this.rainPositions[i * 6 + 5] = rz;
    }
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0x8ea0b2, transparent: true, opacity: 0.24, depthWrite: false })
    );
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Floating ash / dust motes
    this.ashPositions = new Float32Array(this.ashCount * 3);
    for (let i = 0; i < this.ashCount; i++) {
      this.ashPositions[i * 3] = (Math.random() - 0.5) * 36;
      this.ashPositions[i * 3 + 1] = Math.random() * 8;
      this.ashPositions[i * 3 + 2] = (Math.random() - 0.5) * 36;
    }
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(this.ashPositions, 3));
    this.ashPoints = new THREE.Points(
      ashGeo,
      new THREE.PointsMaterial({ color: 0x9ca3af, size: 0.08, transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.ashPoints.frustumCulled = false;
    this.scene.add(this.ashPoints);

    // Pooled 3D particle bursts (blood/wood/sparks)
    this.particleInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      256
    );
    this.particleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInst.frustumCulled = false;
    this.scene.add(this.particleInst);

    // Build preview box
    this.buildPreviewMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 1.4, 2),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, wireframe: true, transparent: true, opacity: 0.75 })
    );
    this.buildPreviewMesh.visible = false;
    this.scene.add(this.buildPreviewMesh);

    this.scene.add(this.staticGroup);
    this.scene.add(this.dynamicGroup);

    // Attach 3D camera-mounted viewmodel (arms + equipped item) to camera
    this.viewmodel = createViewmodelRig(this.mats);
    this.camera.add(this.viewmodel.root);
    this.scene.add(this.camera);

    this.playerRig = createPlayerRig(this.mats);
    this.scene.add(this.playerRig.root);

    this.resize();
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestored = () => {
    this.contextLost = false;
  };

  public get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    this.camInitialized = false;
    return this.cameraMode;
  }

  public adjustZoom(delta: number): void {
    this.thirdDist = THREE.MathUtils.clamp(this.thirdDist + delta, 9.5, 28);
  }

  public resize(): boolean {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return false;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    return true;
  }

  /** Wait for CPU draw completion on software WebGL + pause 80ms so main thread never starves */
  public afterDraw(cb: () => void): number {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      return window.setTimeout(cb, 80);
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let timer = 0;
    const poll = () => {
      if (this.contextLost) return;
      const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (st === gl.UNSIGNALED) {
        timer = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timer = window.setTimeout(cb, 80);
      }
    };
    timer = window.setTimeout(poll, 5);
    return timer;
  }

  /** Accurate 3D ground raycast for mouse aiming & placement */
  public screenToGroundWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
    if (this.raycaster.ray.intersectPlane(_groundPlane, _vec3)) {
      return { x: to2dx(_vec3.x), y: to2dy(_vec3.z) };
    }
    return { x: to2dx(this.camLookCurr.x), y: to2dy(this.camLookCurr.z) };
  }

  /** Populate static 3D city/forest/water/buildings when world is generated or reset */
  public loadWorld(world: WorldData): void {
    if (this.lastWorldRef === world) return;
    this.lastWorldRef = world;

    // Clear old scene contents
    while (this.staticGroup.children.length > 0) this.staticGroup.remove(this.staticGroup.children[0]);
    while (this.dynamicGroup.children.length > 0) this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    this.buildingRigs = [];
    this.campsiteRigs = [];
    this.vehicleRigs.clear();
    this.obstacleMeshes.clear();
    this.structureMeshes.clear();
    this.structureKeyCache.clear();
    this.zombieRigs.clear();
    this.survivorRigs.clear();
    this.lootMeshes.clear();
    this.projMeshes.clear();
    this.propGroups.clear();
    this.treeCanopies = [];
    this.platformRigs.clear();
    this.lowPassageMeshes.clear();
    this.breakableWallRigs.clear();
    this.streetlightPositions = [];
    this.streetlightBulbs = [];
    this.camInitialized = false;

    const worldW = WORLD_SIZE * SCALE;

    // 1. Massive outer ground skirt so terrain never ends in a floating void
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassMap,
      bumpMap: this.textures.grassBump,
      bumpScale: 0.08,
      roughness: 0.96,
      metalness: 0.0,
    });
    const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(worldW + 260, worldW + 260), groundMat);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.set(worldW * 0.5, -0.02, worldW * 0.5);
    baseGround.receiveShadow = true;
    this.staticGroup.add(baseGround);

    // Subtle macro-region terrain color patches
    for (const z of world.zones) {
      const reg = MACRO_REGIONS[z.macroId];
      const patch = new THREE.Mesh(
        new THREE.PlaneGeometry(z.width * SCALE, z.height * SCALE),
        new THREE.MeshStandardMaterial({
          map: this.textures.grassMap,
          color: new THREE.Color(reg.groundColor).multiplyScalar(1.15),
          roughness: 0.96,
          metalness: 0.0,
        })
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(toWx(z.x + z.width * 0.5), 0.0, toWz(z.y + z.height * 0.5));
      patch.receiveShadow = true;
      this.staticGroup.add(patch);
    }

    // 2. Plazas (cracked concrete squares)
    this.buildPlazas(world.plazas);

    // 3. Roads & sidewalks (offset Y to eliminate Z-fighting)
    this.buildRoads(world.roads);

    // 4. Rivers, lakes (animated shader water + muddy banks) & bridges
    this.buildWater(world.waterBodies, world.bridges);

    // 5. Dense InstancedMesh flora (stealth bushes, tall grass, rocks, reeds, logs)
    this.buildFloraInstances(world.flora);

    // 6. Walkable 3D buildings with hinged doors & dynamic roofs
    for (const b of world.buildings) {
      const rig = createBuildingRig(b, this.mats);
      this.staticGroup.add(rig.root);
      this.buildingRigs.push(rig);
    }

    // 7. World props: trees, pines, 6-type vehicles, streetlights, dumpsters, benches, crates
    this.buildProps(world.props);

    // 8. Abandoned campsites
    for (const c of world.campsites) {
      const rig = createCampsiteRig(c, this.mats);
      this.staticGroup.add(rig.root);
      this.campsiteRigs.push(rig);
    }

    // 9. Climbable platforms, crouch-only low passages & breakable walls
    for (const pl of world.platforms) {
      const rig = createPlatformRig(pl, this.mats);
      this.staticGroup.add(rig.group);
      this.platformRigs.set(pl.id, rig);
    }
    for (const lp of world.lowPassages) {
      const g = createLowPassageRig(lp, this.mats);
      this.staticGroup.add(g);
      this.lowPassageMeshes.set(lp.id, g);
    }
    for (const bw of world.breakableWalls) {
      const rig = createBreakableWallRig(bw, this.mats);
      this.staticGroup.add(rig.group);
      this.breakableWallRigs.set(bw.id, rig);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildPlazas(plazas: PlazaRect[]): void {
    for (const pl of plazas) {
      const pw = pl.w * SCALE;
      const pd = pl.h * SCALE;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(pw, Y_SIDEWALK, pd), this.mats.sidewalk);
      mesh.position.set(toWx(pl.x + pl.w * 0.5), Y_SIDEWALK * 0.5, toWz(pl.y + pl.h * 0.5));
      mesh.receiveShadow = true;
      this.staticGroup.add(mesh);
    }
  }

  private buildRoads(roads: RoadSegment[]): void {
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0x6b6040,
      transparent: true,
      opacity: 0.58,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const r of roads) {
      const rw = r.w * SCALE;
      const rd = r.h * SCALE;
      const isH = r.orientation === 'h';
      const cx = toWx(r.x + r.w * 0.5);
      const cz = toWz(r.y + r.h * 0.5);

      // Raised sidewalk curbs flanking both sides of asphalt road (top strictly at Y_SIDEWALK = 0.15m)
      const swDepth = 3.0;
      if (isH) {
        for (const side of [-1, 1]) {
          const swGeo = new THREE.BoxGeometry(rw + 1.2, Y_SIDEWALK, swDepth);
          tileBoxTopUVs(swGeo, rw + 1.2, swDepth, 5.5);
          const sw = new THREE.Mesh(swGeo, this.mats.sidewalk);
          sw.position.set(cx, Y_SIDEWALK * 0.5, cz + side * (rd * 0.5 + swDepth * 0.5));
          sw.receiveShadow = true;
          this.staticGroup.add(sw);
        }
      } else {
        for (const side of [-1, 1]) {
          const swGeo = new THREE.BoxGeometry(swDepth, Y_SIDEWALK, rd + 1.2);
          tileBoxTopUVs(swGeo, swDepth, rd + 1.2, 5.5);
          const sw = new THREE.Mesh(swGeo, this.mats.sidewalk);
          sw.position.set(cx + side * (rw * 0.5 + swDepth * 0.5), Y_SIDEWALK * 0.5, cz);
          sw.receiveShadow = true;
          this.staticGroup.add(sw);
        }
      }

      // Asphalt roadway seated strictly at Y_ROAD = 0.03m (no Z-fighting with grass y=0 or sidewalk y=0.15)
      const deckGeo = new THREE.PlaneGeometry(rw, rd);
      const uv = deckGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * Math.max(1, rw / 7), uv.getY(i) * Math.max(1, rd / 7));
      }
      const deck = new THREE.Mesh(deckGeo, this.mats.asphalt);
      deck.rotation.x = -Math.PI / 2;
      deck.position.set(cx, Y_ROAD, cz);
      deck.receiveShadow = true;
      this.staticGroup.add(deck);

      // Oily street puddles on asphalt
      if (hashRand(cx + cz) > 0.35) {
        const pud = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), this.mats.puddle);
        pud.rotation.x = -Math.PI / 2;
        pud.rotation.z = hashRand(cx * 3) * Math.PI;
        pud.position.set(cx + (hashRand(cz) - 0.5) * (isH ? rw * 0.5 : rw * 0.25), Y_LANE_MARK - 0.005, cz + (hashRand(cx) - 0.5) * (isH ? rd * 0.25 : rd * 0.5));
        this.staticGroup.add(pud);
      }

      // Faded dirty yellow dashed center line strictly at Y_LANE_MARK = 0.045m
      const segLen = isH ? rw : rd;
      const count = Math.max(1, Math.floor(segLen / 5.5));
      for (let i = 0; i < count; i++) {
        const offset = -segLen * 0.5 + 2.5 + i * 5.5;
        if (Math.abs(offset) > segLen * 0.46) continue;
        const dash = new THREE.Mesh(
          new THREE.PlaneGeometry(isH ? 2.2 : 0.16, isH ? 0.16 : 2.2),
          lineMat
        );
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(isH ? cx + offset : cx, Y_LANE_MARK, isH ? cz : cz + offset);
        this.staticGroup.add(dash);
      }
    }
  }

  private buildWater(waterBodies: WaterBody[], bridges: Bridge[]): void {
    const waterMat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.y += sin(p.x * 0.9 + uTime * 1.4) * 0.04 + cos(p.z * 0.7 - uTime * 1.1) * 0.03;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;
        uniform vec3 uSkyColor;
        void main() {
          float ripple = sin(vWorldPos.x * 2.2 + uTime * 1.9) * cos(vWorldPos.z * 2.0 - uTime * 1.4);
          vec3 deepCol = vec3(0.06, 0.11, 0.12);
          vec3 murkyCol = vec3(0.11, 0.16, 0.15);
          vec3 col = mix(deepCol, murkyCol, 0.5 + 0.5 * ripple);
          col = mix(col, uSkyColor * 0.6, 0.22 + 0.1 * max(0.0, ripple));
          gl_FragColor = vec4(col, 0.88);
        }
      `,
    });

    for (const wb of waterBodies) {
      if (wb.kind === 'lake' && wb.cx !== undefined && wb.cy !== undefined && wb.rx && wb.ry) {
        const bank = new THREE.Mesh(
          new THREE.CircleGeometry(1, 24),
          this.mats.mud
        );
        bank.rotation.x = -Math.PI / 2;
        bank.scale.set((wb.rx + 48) * SCALE, (wb.ry + 48) * SCALE, 1);
        bank.position.set(toWx(wb.cx), 0.008, toWz(wb.cy));
        this.staticGroup.add(bank);

        const water = new THREE.Mesh(new THREE.CircleGeometry(1, 24), waterMat);
        water.rotation.x = -Math.PI / 2;
        water.scale.set(wb.rx * SCALE, wb.ry * SCALE, 1);
        water.position.set(toWx(wb.cx), 0.028, toWz(wb.cy));
        this.staticGroup.add(water);
      } else if (wb.kind === 'river' && wb.points && wb.points.length >= 2) {
        const halfW = ((wb.width ?? 160) * 0.5) * SCALE;
        for (let i = 0; i < wb.points.length - 1; i++) {
          const a = wb.points[i];
          const b = wb.points[i + 1];
          const dx = toWx(b.x - a.x);
          const dz = toWz(b.y - a.y);
          const len = Math.hypot(dx, dz) + halfW * 0.6;
          const ang = Math.atan2(dz, dx);
          const mx = toWx((a.x + b.x) * 0.5);
          const mz = toWz((a.y + b.y) * 0.5);

          const bank = new THREE.Mesh(new THREE.PlaneGeometry(len + 2.4, halfW * 2 + 2.8), this.mats.mud);
          bank.rotation.x = -Math.PI / 2;
          bank.rotation.z = -ang;
          bank.position.set(mx, 0.008, mz);
          this.staticGroup.add(bank);

          const seg = new THREE.Mesh(new THREE.PlaneGeometry(len, halfW * 2), waterMat);
          seg.rotation.x = -Math.PI / 2;
          seg.rotation.z = -ang;
          seg.position.set(mx, 0.028, mz);
          this.staticGroup.add(seg);
        }
      }
    }

    // Bridges cleanly elevated over water
    for (const br of bridges) {
      const bw = br.w * SCALE;
      const bd = br.h * SCALE;
      const mat = br.kind === 'concrete' ? this.mats.concrete : br.kind === 'ford' ? this.mats.stone : this.mats.wood;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(bw, br.kind === 'ford' ? 0.14 : 0.28, bd), mat);
      deck.position.set(toWx(br.x + br.w * 0.5), br.kind === 'ford' ? 0.06 : 0.22, toWz(br.y + br.h * 0.5));
      deck.castShadow = br.kind !== 'ford';
      deck.receiveShadow = true;
      this.staticGroup.add(deck);

      if (br.kind !== 'ford') {
        const railGeo = br.orientation === 'h' ? new THREE.BoxGeometry(bw, 0.72, 0.14) : new THREE.BoxGeometry(0.14, 0.72, bd);
        const r1 = new THREE.Mesh(railGeo, matsOrFallback(br.kind === 'wood', this.mats.woodDark, this.mats.metalDark));
        const r2 = r1.clone();
        if (br.orientation === 'h') {
          r1.position.set(deck.position.x, 0.65, deck.position.z - bd * 0.46);
          r2.position.set(deck.position.x, 0.65, deck.position.z + bd * 0.46);
        } else {
          r1.position.set(deck.position.x - bw * 0.46, 0.65, deck.position.z);
          r2.position.set(deck.position.x + bw * 0.46, 0.65, deck.position.z);
        }
        this.staticGroup.add(r1, r2);
      }
    }
  }

  private buildFloraInstances(flora: DecorFlora[]): void {
    const bushes = flora.filter((f) => f.kind === 'dense_bush');
    const rocks = flora.filter((f) => f.kind === 'small_rock');
    const grass = flora.filter((f) => f.kind === 'tall_grass' || f.kind === 'reeds' || f.kind === 'dry_flower');
    const logs = flora.filter((f) => f.kind === 'fallen_log');

    if (bushes.length > 0) {
      const geo = new THREE.DodecahedronGeometry(0.82, 1);
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97 }), bushes.length);
      im.castShadow = !this.isSoftwareGl;
      im.receiveShadow = true;
      bushes.forEach((b, i) => {
        const s = 0.78 + b.scale * 0.5;
        _scale.set(s * 1.18, s * 0.72, s * 1.05);
        _euler.set(0, b.angle, 0);
        _quat.setFromEuler(_euler);
        _vec3.set(toWx(b.x), s * 0.42, toWz(b.y));
        _mat4.compose(_vec3, _quat, _scale);
        im.setMatrixAt(i, _mat4);
        _color.setHex(0x212c1a).offsetHSL(0, (hashRand(i) - 0.5) * 0.08, (hashRand(i + 17) - 0.5) * 0.06);
        im.setColorAt(i, _color);
      });
      im.computeBoundingSphere();
      this.staticGroup.add(im);
    }

    if (rocks.length > 0) {
      const geo = new THREE.DodecahedronGeometry(0.55, 0);
      const im = new THREE.InstancedMesh(geo, this.mats.stone, rocks.length);
      im.castShadow = !this.isSoftwareGl;
      im.receiveShadow = true;
      rocks.forEach((r, i) => {
        const s = 0.6 + r.scale * 0.6;
        _scale.set(s * 1.2, s * 0.65, s);
        _euler.set(hashRand(i) * 0.5, r.angle, 0);
        _quat.setFromEuler(_euler);
        _vec3.set(toWx(r.x), s * 0.25, toWz(r.y));
        _mat4.compose(_vec3, _quat, _scale);
        im.setMatrixAt(i, _mat4);
      });
      im.computeBoundingSphere();
      this.staticGroup.add(im);
    }

    if (grass.length > 0) {
      // Crossed alpha-cutout weed/reed cards (alphaTest: 0.4, DoubleSide) seated flush on ground y = Y_GROUND
      const geo = new THREE.PlaneGeometry(0.95, 1.05);
      geo.translate(0, 0.525, 0);
      const im = new THREE.InstancedMesh(geo, this.mats.foliageCutout, grass.length * 2);
      grass.forEach((gr, i) => {
        const isReed = gr.kind === 'reeds';
        const sy = isReed ? 1.45 : 0.65 + gr.scale * 0.38;
        const sx = isReed ? 0.85 : 0.9 + gr.scale * 0.3;
        for (let cross = 0; cross < 2; cross++) {
          _scale.set(sx, sy, 1);
          _euler.set(0, gr.angle + cross * (Math.PI * 0.5), 0);
          _quat.setFromEuler(_euler);
          _vec3.set(toWx(gr.x), Y_GROUND, toWz(gr.y));
          _mat4.compose(_vec3, _quat, _scale);
          im.setMatrixAt(i * 2 + cross, _mat4);
        }
      });
      im.computeBoundingSphere();
      this.staticGroup.add(im);
    }

    if (logs.length > 0) {
      const geo = new THREE.CylinderGeometry(0.22, 0.26, 2.2, 7);
      geo.rotateZ(Math.PI / 2);
      const im = new THREE.InstancedMesh(geo, this.mats.bark, logs.length);
      im.castShadow = !this.isSoftwareGl;
      logs.forEach((lg, i) => {
        _scale.setScalar(0.85 + lg.scale * 0.35);
        _euler.set(0, lg.angle, 0);
        _quat.setFromEuler(_euler);
        _vec3.set(toWx(lg.x), 0.2, toWz(lg.y));
        _mat4.compose(_vec3, _quat, _scale);
        im.setMatrixAt(i, _mat4);
      });
      im.computeBoundingSphere();
      this.staticGroup.add(im);
    }
  }

  private buildProps(props: WorldProp[]): void {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6);
    const armGeo = new THREE.BoxGeometry(1.4, 0.1, 0.12);
    const bulbGeo = new THREE.BoxGeometry(0.35, 0.14, 0.22);
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 3.2, 7);
    const canopyGeo = new THREE.DodecahedronGeometry(1.85, 0);
    const pineGeo = new THREE.ConeGeometry(1.55, 4.4, 7);

    for (const p of props) {
      const wx = toWx(p.x);
      const wz = toWz(p.y);

      if (p.kind === 'scrap_car') {
        const vr = createVehicleRig(p, this.mats);
        this.staticGroup.add(vr.root);
        this.vehicleRigs.set(p.id, vr);
        continue;
      }

      if (p.kind === 'streetlight') {
        const g = new THREE.Group();
        g.position.set(wx, 0, wz);
        const pole = new THREE.Mesh(poleGeo, this.mats.metalDark);
        pole.position.y = 2.6;
        pole.castShadow = true;
        const arm = new THREE.Mesh(armGeo, this.mats.metalDark);
        arm.position.set(0.65, 5.15, 0);
        const bulb = new THREE.Mesh(
          bulbGeo,
          new THREE.MeshBasicMaterial({ color: 0xffe49c })
        );
        bulb.position.set(1.18, 5.04, 0);
        g.add(pole, arm, bulb);
        this.staticGroup.add(g);
        this.streetlightPositions.push(new THREE.Vector3(wx + 1.18, 4.8, wz));
        this.streetlightBulbs.push(bulb);
        this.propGroups.set(p.id, g);
        continue;
      }

      if (p.kind === 'tree' || p.kind === 'pine') {
        const g = new THREE.Group();
        g.position.set(wx, Y_GROUND, wz);
        const sc = p.scale ?? 1;
        g.scale.setScalar(sc * (0.92 + hashRand(p.x) * 0.24));
        const trunk = new THREE.Mesh(trunkGeo, this.mats.bark);
        trunk.position.y = 1.6;
        trunk.castShadow = true;
        g.add(trunk);
        const canopyGroup = new THREE.Group();
        canopyGroup.position.y = 3.2;
        if (p.kind === 'pine') {
          const c1 = new THREE.Mesh(pineGeo, this.mats.leafDark);
          c1.position.y = 0.6;
          c1.castShadow = true;
          const c2 = new THREE.Mesh(pineGeo, this.mats.leafOlive);
          c2.scale.setScalar(0.72);
          c2.position.y = 2.2;
          c2.castShadow = true;
          canopyGroup.add(c1, c2);
        } else {
          const c1 = new THREE.Mesh(canopyGeo, this.mats.leafOlive);
          c1.position.y = 0.7;
          c1.scale.set(1.15, 0.85, 1.05);
          c1.castShadow = true;
          const c2 = new THREE.Mesh(canopyGeo, this.mats.leafDark);
          c2.scale.setScalar(0.72);
          c2.position.set(0.65, 1.4, 0.4);
          c2.castShadow = true;
          canopyGroup.add(c1, c2);
        }
        g.add(canopyGroup);
        this.treeCanopies.push({ group: canopyGroup, phase: p.x * 0.013 + p.y * 0.019 });
        this.staticGroup.add(g);
        this.propGroups.set(p.id, g);
        continue;
      }

      const g = new THREE.Group();
      g.position.set(wx, 0, wz);
      if (p.kind === 'dumpster') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 1.05), this.mats.rust);
        box.position.y = 0.58;
        box.castShadow = true;
        g.add(box);
      } else if (p.kind === 'bench') {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.52), this.mats.woodDark);
        seat.position.y = 0.48;
        g.add(seat);
      } else {
        const cr = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.85, 1.0), this.mats.wood);
        cr.position.y = 0.425;
        cr.castShadow = true;
        g.add(cr);
      }
      this.staticGroup.add(g);
      this.propGroups.set(p.id, g);
    }
  }

  public renderFrame(state: RenderContextState, world: WorldData, dt: number): void {
    if (this.contextLost) return;
    this.loadWorld(world);

    this.waterUniforms.uTime.value = state.elapsed;

    // 1. Somber Day/Night Lighting & FogExp2
    const sunAngle = (state.timeOfDay - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle); // -1 midnight, 0 dusk/dawn, +1 noon

    // Occasional lightning storm flashes at night/overcast
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 11 + Math.random() * 14;
      this.lightningFlash = 1.0;
    }
    if (state.strobeActive) {
      this.lightningFlash = Math.max(this.lightningFlash, 0.8);
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.4);

    if (sunElev > 0) {
      _skyCurr.lerpColors(_skyDusk, _skyDay, Math.min(1, sunElev * 1.4));
    } else {
      _skyCurr.lerpColors(_skyDusk, _skyNight, Math.min(1, -sunElev * 1.6));
    }
    if (this.lightningFlash > 0.05) {
      _skyCurr.lerp(_color.setHex(0x8899aa), this.lightningFlash * 0.65);
    }

    (this.scene.background as THREE.Color).copy(_skyCurr);
    this.fog.color.copy(_skyCurr);
    this.fog.density = sunElev < -0.1 ? 0.023 : 0.016;
    this.waterUniforms.uSkyColor.value.copy(_skyCurr);

    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.25) / 1.25, 0, 1);
    const titleBoost = state.showPlayer ? 0 : 0.22;
    this.hemiLight.intensity = 0.36 + titleBoost + dayFactor * 0.56 + this.lightningFlash * 1.85;
    this.sunLight.intensity = 0.26 + titleBoost * 0.8 + dayFactor * 0.72 + this.lightningFlash * 2.2;
    this.sunLight.color.setHex(sunElev < 0.12 && sunElev > -0.2 ? 0xc07a60 : 0xc6d0d8);

    const px = toWx(state.player.x);
    const pz = toWz(state.player.y);
    this.sunLight.position.set(px + Math.cos(sunAngle) * 34, Math.max(14, sunElev * 48 + 20), pz + 22);
    this.sunLight.target.position.set(px, 0, pz);

    // 2. Player Character Rig & Held Item
    const crouchT = state.player.crouchT ?? 0;
    const playerZ = state.player.z ?? 0;
    this.playerRig.root.visible = state.showPlayer && this.cameraMode === 'third';
    this.playerRig.root.position.set(px, playerZ, pz);
    // Align forward (+Z in model) to angle (cos, sin) -> atan2(dx, dz)
    const lookYaw = Math.atan2(Math.cos(state.player.angle), Math.sin(state.player.angle));
    this.playerRig.root.rotation.y = lookYaw;
    this.playerRig.backpack.visible = state.player.hasBackpack;

    // Crouch stance compression & forward stealth lean
    this.playerRig.body.scale.y = 1 - crouchT * 0.24;
    this.playerRig.body.position.y = 1.0 - crouchT * 0.34;
    this.playerRig.body.rotation.x = crouchT * 0.26;
    this.playerRig.head.position.y = 1.56 - crouchT * 0.42;
    this.playerRig.leftLeg.scale.y = 1 - crouchT * 0.4;
    this.playerRig.rightLeg.scale.y = 1 - crouchT * 0.4;
    this.playerRig.leftLeg.position.y = 0.62 - crouchT * 0.2;
    this.playerRig.rightLeg.position.y = 0.62 - crouchT * 0.2;
    this.playerRig.leftArm.position.y = 1.18 - crouchT * 0.34;
    this.playerRig.rightArm.position.y = 1.18 - crouchT * 0.34;

    const held = state.player.hotbar[state.player.selectedHotbar]?.itemId ?? null;
    this.playerRig.setHeldItem(held);

    // Gait sync
    const speed = Math.hypot(state.player.vx, state.player.vy);
    const swingAmp = state.player.isSprinting ? 0.85 : crouchT > 0.3 ? 0.32 : 0.55;
    const swing = speed > 10 && state.player.onGround ? Math.sin(state.player.walkPhase * 1.4) * swingAmp : 0;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;
    this.playerRig.leftArm.rotation.x = -swing * 0.65;
    this.playerRig.rightArm.rotation.x = state.player.attackTimer > 0
      ? -1.4 + (1 - state.player.attackTimer / Math.max(0.01, state.player.attackDuration)) * 2.1
      : held === 'flashlight' || held === 'pistol' || held === 'rifle' || held === 'crossbow'
        ? -Math.PI * 0.45
        : swing * 0.45;
    this.applyHitFlash(this.playerRig, state.player.hitFlash > 0);

    // 3. Dual Camera Choreography
    const playerInside = state.buildings.find((b) => isInsideBuilding(state.player.x, state.player.y, b)) ?? null;
    this.updateCamera(state, px, pz, dt);

    // 4. Real Flashlight SpotLight (ONLY when holding flashlight, ON, and battery > 0!)
    const flashActive =
      state.showPlayer &&
      state.player.flashlightOn &&
      held === 'flashlight' &&
      state.player.flashlightBattery > 0;
    if (flashActive) {
      const fx = Math.cos(state.player.angle);
      const fz = Math.sin(state.player.angle);
      const flicker = state.player.flashlightBattery < 18 && Math.sin(state.elapsed * 37) > 0.3 ? 0.3 : 1.0;
      this.flashlight.intensity = 7.4 * flicker;
      const originX = this.cameraMode === 'first' ? this.camera.position.x + fx * 0.25 : px + fx * 0.4;
      const originY = this.cameraMode === 'first' ? this.camera.position.y - 0.14 : 1.45;
      const originZ = this.cameraMode === 'first' ? this.camera.position.z + fz * 0.25 : pz + fz * 0.4;
      this.flashlight.position.set(originX, originY, originZ);
      this.flashlight.target.position.set(
        originX + fx * 14,
        this.cameraMode === 'first' ? originY + Math.sin(this.firstPersonPitch) * 14 : 0.45,
        originZ + fz * 14
      );
      this.flashlightCone.visible = true;
      this.flashlightCone.position.set(originX, originY, originZ);
      this.flashlightCone.lookAt(this.flashlight.target.position);
      if (this.viewmodel.flashLens) {
        (this.viewmodel.flashLens.material as THREE.MeshBasicMaterial).color.setHex(flicker < 0.5 ? 0x6b5c3b : 0xfff3c4);
      }
    } else {
      this.flashlight.intensity = 0;
      this.flashlightCone.visible = false;
      if (this.viewmodel.flashLens) {
        (this.viewmodel.flashLens.material as THREE.MeshBasicMaterial).color.setHex(0x27272a);
      }
    }

    // 4b. Animate camera-attached 3D viewmodel (sway, bob, attack swing, shove, drink/heal, flashlight raise)
    this.updateViewmodel(state, held, speed, crouchT, dt);

    // 5. Move 3 streetlight PointLights to closest poles + flicker + living trees wind sway
    this.updateStreetlights(state.elapsed);
    this.updateWindAndAtmosphere(state, dt);

    // 6. Animate rain streaks around camera
    this.updateRain(dt);

    // 7. Distance culling & building roof/ceiling/door/furniture sync
    this.cullTimer -= dt;
    const doCull = this.cullTimer <= 0;
    if (doCull) this.cullTimer = 0.25;

    const camWx = this.camera.position.x;
    const camWz = this.camera.position.z;
    let bestLamp: { pos: THREE.Vector3; dist: number; phase: number } | null = null;

    for (const rig of this.buildingRigs) {
      const dist = Math.hypot(rig.centerWx - camWx, rig.centerWz - camWz);
      const vis = dist < ACTIVE_RADIUS_M + 26;
      rig.root.visible = vis;
      if (!vis) continue;

      // Permanent ceilings & roofs in mandatory 1st-person mode (never hidden!)
      const shouldHideRoof =
        this.cameraMode === 'third' &&
        playerInside &&
        playerInside.id === rig.building.id;
      const targetOp = shouldHideRoof ? 0.0 : 1.0;
      for (const rm of rig.roofMats) {
        rm.opacity = shouldHideRoof ? 0.0 : THREE.MathUtils.damp(rm.opacity, targetOp, 14, dt);
      }
      rig.roof.visible = this.cameraMode === 'first' || rig.roofMats[0].opacity > 0.03;

      // Real hinged rotating doors
      for (const dr of rig.doors) {
        dr.panel.visible = !dr.door.broken;
        dr.brokenStub.visible = Boolean(dr.door.broken);
        const targetAng = dr.door.open ? (dr.door.horizontal ? Math.PI * 0.48 : -Math.PI * 0.48) : 0;
        dr.currentAngle = THREE.MathUtils.damp(dr.currentAngle, targetAng, 10, dt);
        dr.pivot.rotation.y = dr.currentAngle;
      }

      // Disassembled furniture
      for (const f of rig.building.furniture) {
        const fm = rig.furnitureMeshes.get(f.id);
        if (fm) fm.visible = !f.disassembled;
      }

      // Flickering indoor hanging lamps
      for (const lamp of rig.ceilingLamps) {
        const fWave = Math.sin(state.elapsed * 21 + lamp.phase) * Math.cos(state.elapsed * 7 + lamp.phase);
        const on = fWave > -0.35;
        (lamp.bulb.material as THREE.MeshBasicMaterial).color.setHex(on ? 0xd9e0c8 : 0x2b2926);
        const ld = Math.hypot(lamp.pos.x - camWx, lamp.pos.z - camWz);
        if (on && ld < 18 && (!bestLamp || ld < bestLamp.dist)) {
          bestLamp = { pos: lamp.pos, dist: ld, phase: lamp.phase };
        }
      }

      // Blacksmith forge flicker & starter house CRT TV static glow
      if (rig.forgeFlame && rig.specialLight) {
        const f = 0.86 + Math.sin(state.elapsed * 14 + rig.centerWx) * 0.14;
        rig.forgeFlame.scale.set(1, f, 1);
        rig.specialLight.intensity = 5.4 + Math.sin(state.elapsed * 11) * 1.1;
      }
      if (rig.tvScreen && rig.specialLight) {
        const tv = 0.8 + Math.sin(state.elapsed * 33) * 0.25;
        rig.specialLight.intensity = 4.6 + tv;
      }
    }

    if (bestLamp) {
      this.indoorLampLight.position.copy(bestLamp.pos);
      this.indoorLampLight.intensity = 3.2 + Math.sin(state.elapsed * 28 + bestLamp.phase) * 0.6;
    } else {
      this.indoorLampLight.intensity = 0;
    }

    // Campsite flames & rising smoke
    for (const cr of this.campsiteRigs) {
      const lit = cr.site.fireLit;
      cr.flame.visible = lit;
      if (lit) {
        cr.flame.scale.set(1, 0.85 + Math.sin(state.elapsed * 15) * 0.2, 1);
        cr.fireLight.intensity = 3.6 + Math.sin(state.elapsed * 12) * 0.7;
        if (this.smokeTimer <= 0 && Math.hypot(toWx(cr.site.fireX) - camWx, toWz(cr.site.fireY) - camWz) < 42) {
          this.spawnSmokePuff(toWx(cr.site.fireX), 0.75, toWz(cr.site.fireY));
        }
      } else {
        cr.fireLight.intensity = 0;
      }
    }

    // Sync felled trees & removable vehicle tires
    if (doCull) {
      for (const p of state.props) {
        const g = this.propGroups.get(p.id);
        if (g) g.visible = !p.depleted && Math.hypot(toWx(p.x) - camWx, toWz(p.y) - camWz) < ACTIVE_RADIUS_M;
        const vr = this.vehicleRigs.get(p.id);
        if (vr) {
          vr.root.visible = Math.hypot(toWx(p.x) - camWx, toWz(p.y) - camWz) < ACTIVE_RADIUS_M + 10;
          if (vr.root.visible) {
            for (const wh of vr.wheels) wh.visible = !p.tiresTaken;
          }
        }
      }
    }

    // Sync dynamic obstacles, verticality chests, breakable walls, structures, zombies, survivors, loot, projectiles, sound waves, particles
    this.syncObstacles(state.obstacles, camWx, camWz);
    this.syncVerticalWorld(state.platforms ?? [], state.lowPassages ?? [], state.breakableWalls ?? [], camWx, camWz);
    this.syncStructures(state.structures);
    this.syncZombies(state.zombies, camWx, camWz, dt);
    this.syncSurvivors(state.survivors, camWx, camWz, dt);
    this.syncGroundLoot(state.groundLoot, state.elapsed);
    this.syncProjectiles(state.projectiles);
    this.syncSoundWaves(state.soundWaves);
    this.syncParticles(state.particles);

    // Build preview box
    if (state.buildPreview.active) {
      this.buildPreviewMesh.visible = true;
      this.buildPreviewMesh.position.set(toWx(state.buildPreview.x), 0.7, toWz(state.buildPreview.y));
      (this.buildPreviewMesh.material as THREE.MeshBasicMaterial).color.setHex(
        state.buildPreview.valid ? 0x22c55e : 0xef4444
      );
    } else {
      this.buildPreviewMesh.visible = false;
    }

    this.renderer.render(this.scene, this.camera);
  }

  private updateCamera(state: RenderContextState, px: number, pz: number, dt: number): void {
    if (!state.showPlayer) {
      // Title Screen: dramatic street-level view straight down the open main avenue (y=2400) between abandoned houses
      const t = state.elapsed * 0.14;
      _vec3.set(
        toWx(1320 + Math.sin(t * 0.6) * 60),
        3.6 + Math.sin(t * 0.9) * 0.35,
        toWz(2405 + Math.cos(t * 0.5) * 18)
      );
      _target.set(toWx(1880), 1.9, toWz(2265));
      if (!this.camInitialized) {
        this.camera.position.copy(_vec3);
        this.camInitialized = true;
      } else {
        this.camera.position.lerp(_vec3, Math.min(1, dt * 3));
      }
      this.camera.lookAt(_target);
      return;
    }

    const crouchT = state.player.crouchT ?? 0;
    const playerZ = state.player.z ?? 0;
    const insideFloorOffset = state.buildings.some((b) => isInsideBuilding(state.player.x, state.player.y, b)) ? Y_FLOOR : 0;
    if (this.cameraMode === 'first') {
      const targetEye = PLAYER_EYE_STAND + (PLAYER_EYE_CROUCH - PLAYER_EYE_STAND) * crouchT;
      this.eyeHeightCurr = THREE.MathUtils.damp(this.eyeHeightCurr, targetEye, 13, dt);
      const landBounce = (state.player.landBounce ?? 0) * 0.22;
      const speed = Math.hypot(state.player.vx, state.player.vy);
      const bobY = speed > 10 && state.player.onGround
        ? Math.sin(this.vmBobTime * 2) * (state.player.isSprinting ? 0.055 : 0.028)
        : Math.sin(state.elapsed * 1.4) * 0.008;
      const shakeX = state.shakeX * 0.012;
      const shakeY = state.shakeY * 0.012;
      const eyeY = insideFloorOffset + playerZ + this.eyeHeightCurr + bobY - landBounce;
      this.firstPersonPitch = THREE.MathUtils.clamp(this.firstPersonPitch, -FP_PITCH_LIMIT, FP_PITCH_LIMIT);
      // Map 2D angle (cos, sin) -> Y-up right-handed yaw where camera forward (0,0,-1) = (-sin(yaw), 0, -cos(yaw))
      this.firstPersonYaw = Math.atan2(-Math.cos(state.player.angle), -Math.sin(state.player.angle));
      this.camera.position.set(px + shakeX, eyeY + shakeY, pz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.firstPersonPitch, this.firstPersonYaw, 0, 'YXZ');
      return;
    }

    // Third-person / tactical angled isometric camera
    const zoomDist = state.player.zoomActive ? this.thirdDist * 0.76 : this.thirdDist;
    const tx = toWx(state.cameraX);
    const tz = toWz(state.cameraY);
    _vec3.set(tx, playerZ + zoomDist * 0.84 - crouchT * 0.35, tz + zoomDist * 0.68);
    _target.set(tx + state.shakeX * 0.025, playerZ + 0.9 - crouchT * 0.3, tz + state.shakeY * 0.025);

    if (!this.camInitialized) {
      this.camPosCurr.copy(_vec3);
      this.camLookCurr.copy(_target);
      this.camInitialized = true;
    } else {
      const alpha = 1 - Math.exp(-8.5 * dt);
      this.camPosCurr.lerp(_vec3, alpha);
      this.camLookCurr.lerp(_target, alpha);
    }
    this.camera.position.copy(this.camPosCurr);
    this.camera.lookAt(this.camLookCurr);
  }

  private updateStreetlights(elapsed: number): void {
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    // Find 3 nearest streetlights
    const nearest = this.streetlightPositions
      .map((pos, idx) => ({ pos, idx, d: Math.hypot(pos.x - cx, pos.z - cz) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);

    for (let i = 0; i < this.streetPointLights.length; i++) {
      const pl = this.streetPointLights[i];
      const item = nearest[i];
      if (!item || item.d > 48) {
        pl.intensity = 0;
        continue;
      }
      const flick = item.idx % 3 === 0 && Math.sin(elapsed * 19 + item.idx) > 0.62 ? 0.2 : 1.0;
      pl.position.copy(item.pos);
      pl.intensity = 6.2 * flick;
      const bulb = this.streetlightBulbs[item.idx];
      if (bulb) {
        (bulb.material as THREE.MeshBasicMaterial).color.setHex(flick < 0.5 ? 0x3b3526 : 0xffe49c);
      }
    }
  }

  private updateRain(dt: number): void {
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const attr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const fall = 26 * dt;
    for (let i = 0; i < this.rainCount; i++) {
      const idx = i * 6;
      let y = this.rainPositions[idx + 1] - fall;
      if (y < 0) {
        y = 16 + Math.random() * 6;
        this.rainPositions[idx] = cx + (Math.random() - 0.5) * 42;
        this.rainPositions[idx + 2] = cz + (Math.random() - 0.5) * 42;
      }
      this.rainPositions[idx + 1] = y;
      this.rainPositions[idx + 3] = this.rainPositions[idx] - 0.09;
      this.rainPositions[idx + 4] = y - 0.85;
      this.rainPositions[idx + 5] = this.rainPositions[idx + 2];
    }
    attr.needsUpdate = true;
  }

  private updateViewmodel(
    state: RenderContextState,
    held: import('../types').ItemId | null,
    speed: number,
    crouchT: number,
    dt: number
  ): void {
    const show = state.showPlayer && this.cameraMode === 'first';
    this.viewmodel.root.visible = show;
    if (!show) return;

    this.viewmodel.setItem(held);

    // 1. Camera inertia sway
    const dyaw = state.player.angle - this.lastCamYaw;
    const dpitch = this.firstPersonPitch - this.lastCamPitch;
    this.lastCamYaw = state.player.angle;
    this.lastCamPitch = this.firstPersonPitch;
    const targetSwayX = THREE.MathUtils.clamp(-dyaw * 0.45, -0.06, 0.06);
    const targetSwayY = THREE.MathUtils.clamp(-dpitch * 0.45, -0.05, 0.05);
    this.vmSwayX = THREE.MathUtils.damp(this.vmSwayX, targetSwayX, 10, dt);
    this.vmSwayY = THREE.MathUtils.damp(this.vmSwayY, targetSwayY, 10, dt);

    // 2. Locomotion figure-8 bob + landing bounce
    const moving = speed > 10 && state.player.onGround;
    const bobFreq = state.player.isSprinting ? 7.8 : crouchT > 0.4 ? 3.5 : 5.4;
    this.vmBobTime += dt * (moving ? bobFreq : 1.3);
    const amp = moving ? (state.player.isSprinting ? 0.032 : crouchT > 0.4 ? 0.01 : 0.018) : 0.004;
    const bx = Math.cos(this.vmBobTime) * amp;
    const by = Math.sin(this.vmBobTime * 2) * amp - (state.player.landBounce ?? 0) * 0.09;

    // 3. Attack swing (windup -> slash/slam -> recovery)
    let swingRotX = 0;
    let swingRotZ = 0;
    let swingPosZ = 0;
    let swingPosX = 0;
    if (state.player.attackTimer > 0 && state.player.attackDuration > 0) {
      const p = 1 - state.player.attackTimer / state.player.attackDuration; // 0..1
      if (p < 0.25) {
        const w = p / 0.25;
        swingRotX = w * 0.55;
        swingRotZ = -w * 0.35;
      } else if (p < 0.58) {
        const s = (p - 0.25) / 0.33;
        swingRotX = 0.55 - s * 1.95;
        swingRotZ = -0.35 + s * 0.9;
        swingPosZ = -s * 0.16;
        swingPosX = -s * 0.12;
      } else {
        const r = (p - 0.58) / 0.42;
        swingRotX = -1.4 * (1 - r);
        swingRotZ = 0.55 * (1 - r);
        swingPosZ = -0.16 * (1 - r);
        swingPosX = -0.12 * (1 - r);
      }
    }

    // 4. Use / drink / eat / heal tilt toward camera
    let useTilt = 0;
    let useLift = 0;
    if ((state.player.useAnimTimer ?? 0) > 0) {
      const u = Math.min(1, (state.player.useAnimTimer ?? 0) / 0.45);
      const pulse = Math.sin(u * Math.PI);
      useTilt = pulse * 0.85;
      useLift = pulse * 0.16;
    }

    // 5. Flashlight raised slightly toward center-right
    const isFlash = held === 'flashlight';
    const rBaseX = isFlash ? 0.24 : 0.32;
    const rBaseY = isFlash ? -0.2 : -0.29;
    this.viewmodel.rightArm.position.set(rBaseX + this.vmSwayX + bx + swingPosX, rBaseY + this.vmSwayY + by + useLift, -0.44 + swingPosZ);
    this.viewmodel.rightArm.rotation.set(swingRotX + useTilt * 0.7, useTilt * 0.35, swingRotZ);

    // 6. Left arm shove thrust (Clic derecho)
    const shoveT = state.player.shoveTimer ?? 0;
    const shovePulse = shoveT > 0 ? Math.sin(Math.min(1, shoveT / 0.28) * Math.PI) : 0;
    this.viewmodel.leftArm.position.set(
      -0.34 + this.vmSwayX - bx * 0.6 + shovePulse * 0.14,
      -0.34 + this.vmSwayY - by * 0.5 + shovePulse * 0.14,
      -0.46 - shovePulse * 0.32
    );
    this.viewmodel.leftArm.rotation.set(shovePulse * 0.35, -shovePulse * 0.25, 0);
  }

  private spawnSmokePuff(x: number, y: number, z: number): void {
    if (this.smokePuffs.length >= 24) return;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), this.mats.smoke.clone());
    mesh.position.set(x + (Math.random() - 0.5) * 0.25, y, z + (Math.random() - 0.5) * 0.25);
    this.dynamicGroup.add(mesh);
    this.smokePuffs.push({
      mesh,
      life: 2.6,
      maxLife: 2.6,
      vx: (Math.random() - 0.5) * 0.35 + 0.15,
      vy: 0.75 + Math.random() * 0.35,
      vz: (Math.random() - 0.5) * 0.25,
    });
  }

  private updateWindAndAtmosphere(state: RenderContextState, dt: number): void {
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const t = state.elapsed;

    // Gentle wind sway on tree canopies near player
    for (let i = 0; i < this.treeCanopies.length; i++) {
      const tc = this.treeCanopies[i];
      tc.group.rotation.z = Math.sin(t * 1.15 + tc.phase) * 0.032;
      tc.group.rotation.x = Math.cos(t * 0.9 + tc.phase * 1.3) * 0.022;
    }

    // Floating ash / dust motes drifting across viewport
    const ashAttr = this.ashPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.ashCount; i++) {
      const idx = i * 3;
      let ax = this.ashPositions[idx] + Math.sin(t * 0.7 + i) * 0.35 * dt + 0.25 * dt;
      let ay = this.ashPositions[idx + 1] - 0.28 * dt;
      let az = this.ashPositions[idx + 2] + Math.cos(t * 0.5 + i) * 0.22 * dt;
      if (ay < 0.2 || Math.hypot(ax - cx, az - cz) > 22) {
        ax = cx + (Math.random() - 0.5) * 32;
        ay = 3.5 + Math.random() * 4.5;
        az = cz + (Math.random() - 0.5) * 32;
      }
      this.ashPositions[idx] = ax;
      this.ashPositions[idx + 1] = ay;
      this.ashPositions[idx + 2] = az;
    }
    ashAttr.needsUpdate = true;

    // Rising campfire smoke puffs facing camera
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) this.smokeTimer = 0.42;
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.dynamicGroup.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.smokePuffs.splice(i, 1);
        continue;
      }
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      const frac = 1 - sp.life / sp.maxLife;
      sp.mesh.scale.setScalar(0.8 + frac * 1.9);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.34;
      sp.mesh.quaternion.copy(this.camera.quaternion);
    }
  }

  private syncObstacles(obstacles: WorldObstacle[], camWx: number, camWz: number): void {
    for (const o of obstacles) {
      let m = this.obstacleMeshes.get(o.id);
      const vis = !o.resolved && Math.hypot(toWx(o.x) - camWx, toWz(o.y) - camWz) < ACTIVE_RADIUS_M;
      if (!m && vis) {
        m = createObstacleRig(o, this.mats);
        this.dynamicGroup.add(m);
        this.obstacleMeshes.set(o.id, m);
      }
      if (m) m.visible = vis;
    }
  }

  private syncVerticalWorld(
    platforms: ElevationPlatform[],
    lowPassages: LowPassage[],
    breakableWalls: BreakableWall[],
    camWx: number,
    camWz: number
  ): void {
    const visDist = ACTIVE_RADIUS_M + 18;
    for (const pl of platforms) {
      const rig = this.platformRigs.get(pl.id);
      if (!rig) continue;
      rig.group.visible = Math.hypot(toWx(pl.x + pl.w * 0.5) - camWx, toWz(pl.y + pl.h * 0.5) - camWz) < visDist;
      if (rig.chestMesh && pl.chest) {
        rig.chestMesh.visible = !pl.chest.looted;
      }
    }
    for (const lp of lowPassages) {
      const g = this.lowPassageMeshes.get(lp.id);
      if (g) g.visible = Math.hypot(toWx(lp.x + lp.w * 0.5) - camWx, toWz(lp.y + lp.h * 0.5) - camWz) < visDist;
    }
    const aliveWalls = new Set<string>();
    for (const bw of breakableWalls) {
      aliveWalls.add(bw.id);
      const rig = this.breakableWallRigs.get(bw.id);
      if (!rig) continue;
      rig.group.visible = Math.hypot(toWx(bw.x + bw.w * 0.5) - camWx, toWz(bw.y + bw.h * 0.5) - camWz) < visDist;
      const ratio = bw.maxHp > 0 ? bw.hp / bw.maxHp : 0;
      if (bw.broken !== rig.lastBroken || Math.abs(ratio - rig.lastHpRatio) > 0.05) {
        rig.lastBroken = bw.broken;
        rig.lastHpRatio = ratio;
        if (bw.broken) {
          rig.solidMesh.visible = false;
          rig.solidMesh.parent?.remove(rig.solidMesh);
        } else {
          rig.solidMesh.visible = true;
        }
        rig.lintelMesh.visible = bw.broken && bw.openingType === 'low_crouch';
        rig.rubbleGroup.visible = bw.broken;
        const crackCount = bw.broken ? 0 : ratio < 0.45 ? 4 : ratio < 0.78 ? 3 : 2;
        rig.crackMeshes.forEach((cm, i) => {
          cm.visible = !bw.broken && i < crackCount;
        });
      }
    }
    // Physically remove solid mesh for full-opening walls already spliced out of world.breakableWalls
    for (const [id, rig] of this.breakableWallRigs.entries()) {
      if (!aliveWalls.has(id) && !rig.lastBroken) {
        rig.lastBroken = true;
        rig.lastHpRatio = 0;
        rig.solidMesh.visible = false;
        rig.solidMesh.parent?.remove(rig.solidMesh);
        rig.lintelMesh.visible = false;
        rig.rubbleGroup.visible = true;
        rig.crackMeshes.forEach((cm) => {
          cm.visible = false;
        });
      }
    }
  }

  /** Computes camera forward vector projected onto XZ plane (y = 0) and right vector (forward x up). */
  public getForwardXZ(fallbackAngle: number): { fx: number; fz: number; rx: number; rz: number } {
    this.camera.updateMatrixWorld();
    _fwdTmp.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _fwdTmp.y = 0;
    if (_fwdTmp.lengthSq() > 1e-6) {
      _fwdTmp.normalize();
    } else {
      _fwdTmp.set(Math.cos(fallbackAngle), 0, Math.sin(fallbackAngle));
    }
    _rightTmp.crossVectors(_fwdTmp, THREE.Object3D.DEFAULT_UP).normalize();
    return { fx: _fwdTmp.x, fz: _fwdTmp.z, rx: _rightTmp.x, rz: _rightTmp.z };
  }

  /** Fires a Three.js Raycaster from the exact center of the camera (0, 0) up to maxDistM meters. */
  public raycastCenter(maxDistM = 3.2): CenterHit | null {
    this.camera.updateMatrixWorld();
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const cullR = maxDistM + 6.5;

    const targets: THREE.Object3D[] = [];

    for (const [id, rig] of this.breakableWallRigs.entries()) {
      if (!rig.group.visible || rig.lastBroken || !rig.solidMesh.visible || !rig.solidMesh.parent) continue;
      const wp = rig.group.position;
      if (Math.hypot(wp.x - cx, wp.z - cz) > cullR) continue;
      rig.solidMesh.userData.dzHit = { kind: 'breakable_wall', id };
      targets.push(rig.solidMesh);
    }

    for (const [id, rig] of this.zombieRigs.entries()) {
      if (!rig.root.visible || rig.root.userData.dzAlive === false) continue;
      const wp = rig.root.position;
      if (Math.hypot(wp.x - cx, wp.z - cz) > cullR) continue;
      rig.root.userData.dzHit = { kind: 'zombie', id };
      targets.push(rig.root);
    }

    for (const brig of this.buildingRigs) {
      if (!brig.root.visible) continue;
      if (Math.hypot(brig.centerWx - cx, brig.centerWz - cz) > 26) continue;
      for (const dr of brig.doors) {
        if (dr.door.open || dr.door.broken || !dr.panel.visible) continue;
        dr.panel.userData.dzHit = { kind: 'door', id: dr.door.id, buildingId: brig.building.id };
        targets.push(dr.panel);
      }
    }

    for (const [id, g] of this.propGroups.entries()) {
      if (!g.visible) continue;
      const wp = g.position;
      if (Math.hypot(wp.x - cx, wp.z - cz) > cullR) continue;
      g.userData.dzHit = { kind: 'prop', id };
      targets.push(g);
    }

    if (targets.length === 0) return null;

    this.raycaster.setFromCamera(_zeroNdc, this.camera);
    this.raycaster.near = 0.05;
    this.raycaster.far = maxDistM;

    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      if (hit.distance > maxDistM) break;
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const meta = cur.userData?.dzHit as
          | { kind: 'breakable_wall' | 'zombie' | 'prop'; id: string }
          | { kind: 'door'; id: string; buildingId: string }
          | undefined;
        if (meta) {
          if (meta.kind === 'door') {
            return { kind: 'door', id: meta.id, buildingId: meta.buildingId, distance: hit.distance, point: hit.point.clone() };
          }
          return { kind: meta.kind, id: meta.id, distance: hit.distance, point: hit.point.clone() };
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  private syncStructures(structures: PlayerStructure[]): void {
    const alive = new Set<string>();
    for (const s of structures) {
      alive.add(s.id);
      const key = `${s.kind}|${s.lit}|${s.isOpen}`;
      if (!this.structureMeshes.has(s.id) || this.structureKeyCache.get(s.id) !== key) {
        const old = this.structureMeshes.get(s.id);
        if (old) this.dynamicGroup.remove(old);
        const rig = createStructureRig(s, this.mats);
        this.dynamicGroup.add(rig);
        this.structureMeshes.set(s.id, rig);
        this.structureKeyCache.set(s.id, key);
      }
    }
    for (const [id, mesh] of this.structureMeshes.entries()) {
      if (!alive.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.structureMeshes.delete(id);
        this.structureKeyCache.delete(id);
      }
    }
  }

  private syncZombies(zombies: Zombie[], camWx: number, camWz: number, dt: number): void {
    const alive = new Set<string>();
    const t = performance.now() * 0.001;
    for (const z of zombies) {
      const wx = toWx(z.x);
      const wz = toWz(z.y);
      const dist = Math.hypot(wx - camWx, wz - camWz);
      if (dist > ACTIVE_RADIUS_M) {
        const old = this.zombieRigs.get(z.id);
        if (old) old.root.visible = false;
        continue;
      }
      alive.add(z.id);
      let rig = this.zombieRigs.get(z.id);
      if (!rig) {
        rig = createZombieRig(z, this.mats);
        this.dynamicGroup.add(rig.root);
        this.zombieRigs.set(z.id, rig);
      }
      rig.root.visible = true;
      rig.root.userData.dzAlive = z.state !== 'ko';
      const floorY = z.z ?? 0;
      const seed = z.animSeed ?? hashRand(z.homeX + z.homeY) * 10;

      if (z.state === 'ko') {
        // Progressive death collapse onto floorY + 0.1 instead of vanishing instantly
        const dp = Math.min(1, z.deathTimer ?? 1);
        const eased = 1 - (1 - dp) * (1 - dp);
        rig.root.position.set(wx, floorY + 0.1 * eased, wz);
        rig.body.rotation.x = THREE.MathUtils.lerp(0, Math.PI * 0.49, eased);
        rig.body.position.y = THREE.MathUtils.lerp(0, 0.14, eased);
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.35, dt * 6);
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, 0.4, dt * 6);
        this.applyHitFlash(rig, false);
        continue;
      }

      rig.root.position.set(wx, floorY, wz);
      rig.root.rotation.y = Math.atan2(Math.cos(z.angle), Math.sin(z.angle));
      rig.body.position.y = 0;

      // Skip detailed limb animation beyond 44m for crisp FPS
      if (dist > 44) {
        this.applyHitFlash(rig, z.hitFlash > 0);
        continue;
      }

      const spd = Math.hypot(z.vx, z.vy);
      if (z.state === 'windup' || z.state === 'bashing') {
        // Rapid arm raise & slam synced with attack/door-bash
        const slam = Math.sin(t * 14 + seed);
        rig.torsoGroup.rotation.x = 0.24 + slam * 0.18;
        rig.leftArm.rotation.x = -Math.PI * 0.85 + Math.max(0, slam) * 0.9;
        rig.rightArm.rotation.x = -Math.PI * 0.85 + Math.max(0, -slam) * 0.9;
        rig.leftElbow.rotation.x = -0.35;
        rig.rightElbow.rotation.x = -0.35;
      } else if (z.state === 'chase') {
        // Aggressive forward hunch, grabbing outstretched arms, erratic sway
        const w = z.walkPhase * 1.45;
        rig.body.rotation.x = 0.16;
        rig.torsoGroup.rotation.x = 0.22;
        rig.torsoGroup.rotation.z = Math.sin(w * 0.9 + seed) * 0.12;
        rig.head.rotation.y = Math.sin(t * 3.1 + seed) * 0.16;
        rig.leftLeg.rotation.x = Math.sin(w) * 0.65;
        rig.rightLeg.rotation.x = -Math.sin(w) * 0.55;
        rig.leftKnee.rotation.x = Math.max(0, -Math.sin(w)) * 0.45;
        rig.rightKnee.rotation.x = Math.max(0, Math.sin(w)) * 0.45;
        rig.leftArm.rotation.x = -Math.PI * 0.5 + Math.sin(w) * 0.24;
        rig.rightArm.rotation.x = -Math.PI * 0.5 - Math.sin(w) * 0.24;
        rig.leftElbow.rotation.x = -0.45;
        rig.rightElbow.rotation.x = -0.45;
      } else if (spd > 6) {
        // Asymmetric limping patrol leg drag
        const w = z.walkPhase * 1.1;
        rig.body.rotation.x = 0.06;
        rig.torsoGroup.rotation.x = 0.1 + Math.sin(w * 0.5) * 0.05;
        rig.torsoGroup.rotation.z = Math.sin(w) * 0.09;
        rig.leftLeg.rotation.x = Math.sin(w) * 0.48;
        rig.rightLeg.rotation.x = -Math.sin(w) * 0.26;
        rig.leftKnee.rotation.x = Math.max(0, -Math.sin(w)) * 0.35;
        rig.rightKnee.rotation.x = 0.14;
        rig.leftArm.rotation.x = -Math.PI * 0.36 + Math.sin(w) * 0.12;
        rig.rightArm.rotation.x = -Math.PI * 0.24 - Math.sin(w) * 0.1;
        rig.leftElbow.rotation.x = -0.3;
        rig.rightElbow.rotation.x = -0.22;
      } else {
        // Idle heavy breathing & eerie slow head scan
        const br = Math.sin(t * 2.1 + seed);
        rig.body.rotation.x = 0;
        rig.torsoGroup.rotation.x = 0.08 + br * 0.04;
        rig.torsoGroup.rotation.z = br * 0.025;
        rig.head.rotation.y = Math.sin(t * 0.7 + seed) * 0.35;
        rig.leftLeg.rotation.x = 0;
        rig.rightLeg.rotation.x = 0;
        rig.leftKnee.rotation.x = 0;
        rig.rightKnee.rotation.x = 0;
        rig.leftArm.rotation.x = -0.6 + br * 0.08;
        rig.rightArm.rotation.x = -0.55 - br * 0.08;
      }

      // Hit recoil backward + flash
      if (z.hitFlash > 0) {
        rig.torsoGroup.rotation.x -= 0.35;
      }
      this.applyHitFlash(rig, z.hitFlash > 0);
    }
    for (const [id, rig] of this.zombieRigs.entries()) {
      if (!alive.has(id) && !zombies.some((z) => z.id === id)) {
        this.dynamicGroup.remove(rig.root);
        this.zombieRigs.delete(id);
      }
    }
  }

  private syncSurvivors(survivors: Survivor[], camWx: number, camWz: number, _dt: number): void {
    const t = performance.now() * 0.001;
    for (const s of survivors) {
      const wx = toWx(s.x);
      const wz = toWz(s.y);
      const near = Math.hypot(wx - camWx, wz - camWz) < ACTIVE_RADIUS_M;
      let rig = this.survivorRigs.get(s.id);
      if (!rig && near) {
        rig = createSurvivorRig(s, this.mats);
        this.dynamicGroup.add(rig.root);
        this.survivorRigs.set(s.id, rig);
      }
      if (!rig) continue;
      rig.root.visible = near;
      if (!near) continue;
      rig.root.position.set(wx, 0, wz);
      rig.root.rotation.y = Math.atan2(Math.cos(s.angle), Math.sin(s.angle));
      rig.backpack.visible = s.recruited;
      const spd = Math.hypot(s.vx, s.vy);
      if (s.taskState === 'chop') {
        const chop = Math.sin(t * 7.5);
        rig.torsoGroup.rotation.y = chop * 0.25;
        rig.rightArm.rotation.x = -1.2 + chop * 1.1;
        rig.leftArm.rotation.x = -0.9 + chop * 0.8;
        rig.setHeldItem('axe');
      } else if (s.taskState === 'repair') {
        const hammer = Math.sin(t * 9.0);
        rig.torsoGroup.rotation.y = 0;
        rig.rightArm.rotation.x = -1.1 + hammer * 0.95;
        rig.leftArm.rotation.x = -0.45;
        rig.setHeldItem('hammer');
      } else {
        rig.torsoGroup.rotation.y = 0;
        const swing = spd > 6 ? Math.sin(s.walkPhase * 1.3) * 0.5 : 0;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftKnee.rotation.x = Math.max(0, -swing) * 0.4;
        rig.rightKnee.rotation.x = Math.max(0, swing) * 0.4;
        rig.leftArm.rotation.x = -swing * 0.55;
        rig.rightArm.rotation.x = swing * 0.45;
        rig.setHeldItem(s.role === 'Centinela' ? 'pistol' : s.role === 'Constructor' ? 'hammer' : 'axe');
      }
    }
  }

  private syncGroundLoot(loot: GroundLoot[], elapsed: number): void {
    const alive = new Set<string>();
    for (const item of loot) {
      alive.add(item.id);
      let m = this.lootMeshes.get(item.id);
      if (!m) {
        m = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.34, 0.4),
          new THREE.MeshStandardMaterial({
            color: item.itemId === 'backpack' ? 0x8b6f47 : item.itemId === 'flashlight' ? 0xe5d39b : item.itemId === 'pocket_knife' ? 0xb8c0c8 : 0xb39a6e,
            emissive: item.itemId === 'backpack' ? 0x4b381d : item.itemId === 'pocket_knife' ? 0x3b424d : 0x544020,
            emissiveIntensity: 0.65,
            roughness: 0.52,
            metalness: item.itemId === 'pocket_knife' ? 0.5 : 0.12,
          })
        );
        m.castShadow = true;
        this.dynamicGroup.add(m);
        this.lootMeshes.set(item.id, m);
      }
      m.position.set(toWx(item.x), 0.25 + Math.sin(elapsed * 3.2 + item.bobPhase) * 0.08, toWz(item.y));
      m.rotation.y = elapsed * 1.1 + item.bobPhase;
    }
    for (const [id, m] of this.lootMeshes.entries()) {
      if (!alive.has(id)) {
        this.dynamicGroup.remove(m);
        this.lootMeshes.delete(id);
      }
    }
  }

  private syncProjectiles(projs: Projectile[]): void {
    const alive = new Set<string>();
    for (const p of projs) {
      alive.add(p.id);
      let m = this.projMeshes.get(p.id);
      if (!m) {
        const col = p.kind === 'molotov' ? 0xf97316 : p.kind === 'phone' ? 0x94a3b8 : 0xfef08a;
        m = new THREE.Mesh(new THREE.SphereGeometry(p.kind === 'molotov' || p.kind === 'phone' ? 0.16 : 0.08, 6, 6), new THREE.MeshBasicMaterial({ color: col }));
        this.dynamicGroup.add(m);
        this.projMeshes.set(p.id, m);
      }
      m.position.set(toWx(p.x), 1.15, toWz(p.y));
    }
    for (const [id, m] of this.projMeshes.entries()) {
      if (!alive.has(id)) {
        this.dynamicGroup.remove(m);
        this.projMeshes.delete(id);
      }
    }
  }

  private syncSoundWaves(waves: SoundWave[]): void {
    while (this.waveMeshes.length < waves.length) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1.0, 28),
        new THREE.MeshBasicMaterial({ color: 0x991b1b, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      this.dynamicGroup.add(ring);
      this.waveMeshes.push(ring);
    }
    for (let i = 0; i < this.waveMeshes.length; i++) {
      const ring = this.waveMeshes[i];
      if (i >= waves.length) {
        ring.visible = false;
        continue;
      }
      const w = waves[i];
      ring.visible = true;
      const r = Math.max(0.2, w.radius * SCALE);
      ring.position.set(toWx(w.x), 0.12, toWz(w.y));
      ring.scale.set(r, r, 1);
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.color.set(w.color ?? '#991B1B');
      mat.opacity = Math.max(0, (w.life / Math.max(0.01, w.maxLife)) * 0.55);
    }
  }

  private syncParticles(particles: RenderContextState['particles']): void {
    for (let i = 0; i < 256; i++) {
      const pt = particles[i];
      if (!pt || !pt.active) {
        this.particleDummy.position.set(0, -100, 0);
        this.particleDummy.scale.setScalar(0.001);
      } else {
        const lifeT = pt.life / Math.max(0.01, pt.maxLife);
        this.particleDummy.position.set(toWx(pt.x), 0.9 + (1 - lifeT) * 0.6, toWz(pt.y));
        this.particleDummy.scale.setScalar(Math.max(0.2, pt.radius * 0.18 * lifeT));
        _color.set(pt.color);
        this.particleInst.setColorAt(i, _color);
      }
      this.particleDummy.updateMatrix();
      this.particleInst.setMatrixAt(i, this.particleDummy.matrix);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
  }

  private applyHitFlash(rig: CharacterRig, flashing: boolean): void {
    for (let i = 0; i < rig.hitMats.length; i++) {
      rig.hitMats[i].color.setHex(flashing ? 0xef4444 : rig.baseColors[i]);
    }
  }

  public dispose(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.mats.dispose();
    this.textures.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

function matsOrFallback(cond: boolean, a: THREE.Material, b: THREE.Material): THREE.Material {
  return cond ? a : b;
}

function tileBoxTopUVs(geo: THREE.BoxGeometry, widthM: number, depthM: number, tileSizeM: number): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const rx = Math.max(1, widthM / tileSizeM);
  const rz = Math.max(1, depthM / tileSizeM);
  // Top face (+Y) uses vertex indices 8..11 in BoxGeometry
  for (let i = 8; i < 12; i++) {
    uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * rz);
  }
  uv.needsUpdate = true;
}
