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
  hashRand,
  PLAYER_EYE_HEIGHT,
  SCALE,
  SHADOW_FRUSTUM_M,
  to2dx,
  to2dy,
  toWx,
  toWz,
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
  createZombieRig,
  MaterialLib,
  PlatformRig,
  VehicleRig,
} from './models';

const _vec3 = new THREE.Vector3();
const _target = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _skyDay = new THREE.Color(0x4a5054);
const _skyDusk = new THREE.Color(0x3a2324);
const _skyNight = new THREE.Color(0x0b0e14);
const _skyCurr = new THREE.Color();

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
  private streetlightPositions: THREE.Vector3[] = [];
  private streetlightBulbs: THREE.Mesh[] = [];
  private lightningTimer = 14;
  private lightningFlash = 0;

  // Weather: 3D rain streaks
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private readonly rainCount = 480;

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
  private buildPreviewMesh: THREE.Mesh;
  private particleInst: THREE.InstancedMesh;
  private particleDummy = new THREE.Object3D();

  // Tree/prop tracking for felled trees
  private propGroups = new Map<string, THREE.Group>();

  // Camera state
  public cameraMode: CameraMode = 'third';
  public firstPersonYaw = 0;
  public firstPersonPitch = 0;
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

    // Pool of 3 dynamic streetlight PointLights moved to nearest active poles
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffcf86, 0, 26, 1.45);
      this.scene.add(pl);
      this.streetPointLights.push(pl);
    }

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
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.06, pd), this.mats.sidewalk);
      mesh.position.set(toWx(pl.x + pl.w * 0.5), 0.015, toWz(pl.y + pl.h * 0.5));
      mesh.receiveShadow = true;
      this.staticGroup.add(mesh);
    }
  }

  private buildRoads(roads: RoadSegment[]): void {
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x6b6040, transparent: true, opacity: 0.55 });
    for (const r of roads) {
      const rw = r.w * SCALE;
      const rd = r.h * SCALE;
      const isH = r.orientation === 'h';
      const cx = toWx(r.x + r.w * 0.5);
      const cz = toWz(r.y + r.h * 0.5);

      // Sidewalk curb slightly wider and lower/cleanly separated
      const swW = isH ? rw + 1.0 : rw + 2.4;
      const swD = isH ? rd + 2.4 : rd + 1.0;
      const swGeo = new THREE.BoxGeometry(swW, 0.12, swD);
      tileBoxTopUVs(swGeo, swW, swD, 5.5);
      const sw = new THREE.Mesh(swGeo, this.mats.sidewalk);
      sw.position.set(cx, 0.01, cz);
      sw.receiveShadow = true;
      this.staticGroup.add(sw);

      // Wet cracked asphalt deck raised above sidewalk by >= 0.02
      const deckGeo = new THREE.BoxGeometry(rw, 0.05, rd);
      tileBoxTopUVs(deckGeo, rw, rd, 7.0);
      const deck = new THREE.Mesh(deckGeo, this.mats.asphalt);
      deck.position.set(cx, 0.045, cz);
      deck.receiveShadow = true;
      this.staticGroup.add(deck);

      // Faded dirty yellow dashed center line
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
        dash.position.set(isH ? cx + offset : cx, 0.075, isH ? cz : cz + offset);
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
      const geo = new THREE.ConeGeometry(0.24, 0.75, 4);
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }), grass.length);
      grass.forEach((gr, i) => {
        const isReed = gr.kind === 'reeds';
        _scale.set(isReed ? 0.6 : 1.0, isReed ? 1.45 : 0.7 + gr.scale * 0.4, isReed ? 0.6 : 1.0);
        _euler.set((hashRand(i) - 0.5) * 0.2, gr.angle, (hashRand(i + 5) - 0.5) * 0.2);
        _quat.setFromEuler(_euler);
        _vec3.set(toWx(gr.x), isReed ? 0.5 : 0.26, toWz(gr.y));
        _mat4.compose(_vec3, _quat, _scale);
        im.setMatrixAt(i, _mat4);
        _color.setHex(isReed ? 0x4b4a30 : 0x3b4228);
        im.setColorAt(i, _color);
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
        g.position.set(wx, 0, wz);
        const sc = p.scale ?? 1;
        g.scale.setScalar(sc * (0.92 + hashRand(p.x) * 0.24));
        const trunk = new THREE.Mesh(trunkGeo, this.mats.bark);
        trunk.position.y = 1.6;
        trunk.castShadow = true;
        g.add(trunk);
        if (p.kind === 'pine') {
          const c1 = new THREE.Mesh(pineGeo, this.mats.leafDark);
          c1.position.y = 3.8;
          c1.castShadow = true;
          const c2 = new THREE.Mesh(pineGeo, this.mats.leafOlive);
          c2.scale.setScalar(0.72);
          c2.position.y = 5.4;
          c2.castShadow = true;
          g.add(c1, c2);
        } else {
          const c1 = new THREE.Mesh(canopyGeo, this.mats.leafOlive);
          c1.position.y = 3.9;
          c1.scale.set(1.15, 0.85, 1.05);
          c1.castShadow = true;
          const c2 = new THREE.Mesh(canopyGeo, this.mats.leafDark);
          c2.scale.setScalar(0.72);
          c2.position.set(0.65, 4.6, 0.4);
          c2.castShadow = true;
          g.add(c1, c2);
        }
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
      const flicker = state.player.flashlightBattery < 18 && Math.sin(state.elapsed * 37) > 0.3 ? 0.35 : 1.0;
      this.flashlight.intensity = 6.2 * flicker;
      const originX = this.cameraMode === 'first' ? this.camera.position.x : px + fx * 0.4;
      const originY = this.cameraMode === 'first' ? this.camera.position.y - 0.16 : 1.45;
      const originZ = this.cameraMode === 'first' ? this.camera.position.z : pz + fz * 0.4;
      this.flashlight.position.set(originX, originY, originZ);
      this.flashlight.target.position.set(
        originX + fx * 14,
        this.cameraMode === 'first' ? originY + Math.sin(this.firstPersonPitch) * 14 : 0.45,
        originZ + fz * 14
      );
      this.flashlightCone.visible = true;
      this.flashlightCone.position.set(originX, originY, originZ);
      this.flashlightCone.lookAt(this.flashlight.target.position);
    } else {
      this.flashlight.intensity = 0;
      this.flashlightCone.visible = false;
    }

    // 5. Move 3 streetlight PointLights to closest poles + flicker
    this.updateStreetlights(state.elapsed);

    // 6. Animate rain streaks around camera
    this.updateRain(dt);

    // 7. Distance culling & building roof/door/furniture sync
    this.cullTimer -= dt;
    const doCull = this.cullTimer <= 0;
    if (doCull) this.cullTimer = 0.25;

    const camWx = this.camera.position.x;
    const camWz = this.camera.position.z;

    for (const rig of this.buildingRigs) {
      const dist = Math.hypot(rig.centerWx - camWx, rig.centerWz - camWz);
      const vis = dist < ACTIVE_RADIUS_M + 26;
      rig.root.visible = vis;
      if (!vis) continue;

      // Dynamic roof hide in 3rd-person view when player is inside (instant cut on first frame so interior is clear)
      const shouldHideRoof =
        this.cameraMode === 'third' &&
        playerInside &&
        playerInside.id === rig.building.id;
      const targetOp = shouldHideRoof ? 0.0 : 1.0;
      for (const rm of rig.roofMats) {
        rm.opacity = shouldHideRoof ? 0.0 : THREE.MathUtils.damp(rm.opacity, targetOp, 14, dt);
      }
      rig.roof.visible = rig.roofMats[0].opacity > 0.03;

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

      // Blacksmith forge flicker & starter house CRT TV static glow
      if (rig.forgeFlame && rig.specialLight) {
        const f = 0.86 + Math.sin(state.elapsed * 14 + rig.centerWx) * 0.14;
        rig.forgeFlame.scale.set(1, f, 1);
        rig.specialLight.intensity = 4.6 + Math.sin(state.elapsed * 11) * 0.9;
      }
      if (rig.tvScreen && rig.specialLight) {
        const tv = 0.8 + Math.sin(state.elapsed * 33) * 0.25;
        rig.specialLight.intensity = 4.2 + tv;
      }
    }

    // Campsite flames
    for (const cr of this.campsiteRigs) {
      const lit = cr.site.fireLit;
      cr.flame.visible = lit;
      if (lit) {
        cr.flame.scale.set(1, 0.85 + Math.sin(state.elapsed * 15) * 0.2, 1);
        cr.fireLight.intensity = 3.2 + Math.sin(state.elapsed * 12) * 0.6;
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
    if (this.cameraMode === 'first') {
      const shake = (state.shakeX + state.shakeY) * 0.008;
      const eyeY = playerZ + PLAYER_EYE_HEIGHT - crouchT * 0.76;
      this.camera.position.set(px + shake, eyeY, pz);
      const lx = px + Math.cos(state.player.angle) * Math.cos(this.firstPersonPitch) * 12;
      const ly = eyeY + Math.sin(this.firstPersonPitch) * 12;
      const lz = pz + Math.sin(state.player.angle) * Math.cos(this.firstPersonPitch) * 12;
      this.camera.lookAt(lx, ly, lz);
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
    for (const bw of breakableWalls) {
      const rig = this.breakableWallRigs.get(bw.id);
      if (!rig) continue;
      rig.group.visible = Math.hypot(toWx(bw.x + bw.w * 0.5) - camWx, toWz(bw.y + bw.h * 0.5) - camWz) < visDist;
      const ratio = bw.maxHp > 0 ? bw.hp / bw.maxHp : 0;
      if (bw.broken !== rig.lastBroken || Math.abs(ratio - rig.lastHpRatio) > 0.05) {
        rig.lastBroken = bw.broken;
        rig.lastHpRatio = ratio;
        rig.solidMesh.visible = !bw.broken;
        rig.lintelMesh.visible = bw.broken && bw.openingType === 'low_crouch';
        rig.rubbleGroup.visible = bw.broken;
        const crackCount = bw.broken ? 0 : ratio < 0.45 ? 4 : ratio < 0.78 ? 3 : 2;
        rig.crackMeshes.forEach((cm, i) => {
          cm.visible = !bw.broken && i < crackCount;
        });
      }
    }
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
    for (const z of zombies) {
      const wx = toWx(z.x);
      const wz = toWz(z.y);
      if (Math.hypot(wx - camWx, wz - camWz) > ACTIVE_RADIUS_M) {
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
      rig.root.position.set(wx, 0, wz);
      rig.root.rotation.y = Math.atan2(Math.cos(z.angle), Math.sin(z.angle));
      const swing = Math.sin(z.walkPhase * 1.2) * 0.45;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      if (z.state === 'ko') {
        rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, Math.PI * 0.48, 8, dt);
      } else {
        rig.body.rotation.x = 0;
        const armReach = z.state === 'windup' ? -Math.PI * 0.85 : -Math.PI * 0.42;
        rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, armReach, 10, dt);
        rig.rightArm.rotation.x = rig.leftArm.rotation.x;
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
      const swing = Math.hypot(s.vx, s.vy) > 6 ? Math.sin(s.walkPhase * 1.3) * 0.45 : 0;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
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
