import * as THREE from 'three';
import {
  BreakableWall,
  Building,
  Campsite,
  DoorObj,
  ElevationPlatform,
  FurnitureObj,
  ItemId,
  LowPassage,
  PlayerStructure,
  Survivor,
  WorldObstacle,
  WorldProp,
  Zombie,
} from '../types';
import { DOOR_HEIGHT, ROOF_THICKNESS, SCALE, toWx, toWz, WALL_HEIGHT, WINDOW_HEIGHT, WINDOW_SILL } from './constants';
import { TextureBundle } from './textures';

export interface MaterialLib {
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  dirt: THREE.MeshStandardMaterial;
  mud: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  rust: THREE.MeshStandardMaterial;
  tile: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  tire: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  leafDark: THREE.MeshStandardMaterial;
  leafOlive: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  clothOlive: THREE.MeshStandardMaterial;
  clothTan: THREE.MeshStandardMaterial;
  blood: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  ambulanceCross: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createMaterialLib(tex: TextureBundle): MaterialLib {
  const mats: THREE.Material[] = [];
  const t = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  return {
    asphalt: t(new THREE.MeshStandardMaterial({ map: tex.asphaltMap, bumpMap: tex.asphaltBump, bumpScale: 0.06, roughness: 0.78, metalness: 0.06 })),
    sidewalk: t(new THREE.MeshStandardMaterial({ map: tex.sidewalkMap, bumpMap: tex.sidewalkBump, bumpScale: 0.05, roughness: 0.9, metalness: 0.02 })),
    grass: t(new THREE.MeshStandardMaterial({ map: tex.grassMap, bumpMap: tex.grassBump, bumpScale: 0.08, roughness: 0.96, metalness: 0.0 })),
    dirt: t(new THREE.MeshStandardMaterial({ map: tex.dirtMap, roughness: 0.96, metalness: 0.0 })),
    mud: t(new THREE.MeshStandardMaterial({ map: tex.mudMap, roughness: 0.72, metalness: 0.04 })),
    brick: t(new THREE.MeshStandardMaterial({ map: tex.brickMap, bumpMap: tex.brickBump, bumpScale: 0.08, roughness: 0.92, metalness: 0.02 })),
    concrete: t(new THREE.MeshStandardMaterial({ map: tex.concreteMap, bumpMap: tex.concreteBump, bumpScale: 0.06, roughness: 0.9, metalness: 0.03 })),
    wood: t(new THREE.MeshStandardMaterial({ map: tex.woodMap, bumpMap: tex.woodBump, bumpScale: 0.05, roughness: 0.86, metalness: 0.02 })),
    woodDark: t(new THREE.MeshStandardMaterial({ map: tex.woodMap, bumpMap: tex.woodBump, bumpScale: 0.05, color: 0x7c6a5a, roughness: 0.9, metalness: 0.02 })),
    metal: t(new THREE.MeshStandardMaterial({ map: tex.metalMap, bumpMap: tex.metalBump, bumpScale: 0.05, roughness: 0.56, metalness: 0.62 })),
    metalDark: t(new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.48, metalness: 0.72 })),
    rust: t(new THREE.MeshStandardMaterial({ map: tex.metalMap, color: 0x8f5b42, bumpMap: tex.metalBump, bumpScale: 0.07, roughness: 0.84, metalness: 0.35 })),
    tile: t(new THREE.MeshStandardMaterial({ map: tex.tileMap, bumpMap: tex.tileBump, bumpScale: 0.04, roughness: 0.7, metalness: 0.04 })),
    glass: t(new THREE.MeshStandardMaterial({ color: 0x3b4a56, roughness: 0.28, metalness: 0.15, transparent: true, opacity: 0.44, depthWrite: false })),
    tire: t(new THREE.MeshStandardMaterial({ color: 0x161719, roughness: 0.95, metalness: 0.05 })),
    bark: t(new THREE.MeshStandardMaterial({ color: 0x3a2e25, bumpMap: tex.woodBump, bumpScale: 0.08, roughness: 0.96, metalness: 0.0 })),
    leafDark: t(new THREE.MeshStandardMaterial({ color: 0x293221, roughness: 0.94, metalness: 0.0 })),
    leafOlive: t(new THREE.MeshStandardMaterial({ color: 0x3b422a, roughness: 0.92, metalness: 0.0 })),
    stone: t(new THREE.MeshStandardMaterial({ color: 0x4c4d4a, bumpMap: tex.concreteBump, bumpScale: 0.07, roughness: 0.95, metalness: 0.04 })),
    clothOlive: t(new THREE.MeshStandardMaterial({ color: 0x3d4736, roughness: 0.94, metalness: 0.0 })),
    clothTan: t(new THREE.MeshStandardMaterial({ color: 0x5c4f3d, roughness: 0.94, metalness: 0.0 })),
    blood: t(new THREE.MeshStandardMaterial({ color: 0x4d1418, roughness: 0.55, metalness: 0.04 })),
    contactShadow: t(new THREE.MeshBasicMaterial({ map: tex.contactShadow, transparent: true, opacity: 0.55, depthWrite: false })),
    ambulanceCross: t(new THREE.MeshStandardMaterial({ map: tex.ambulanceCross, roughness: 0.7, metalness: 0.12 })),
    dispose: () => {
      for (const m of mats) m.dispose();
    },
  };
}

const shadowGeo = new THREE.CircleGeometry(1, 16);
shadowGeo.rotateX(-Math.PI / 2);

function makeContactShadow(mat: THREE.Material, radiusX: number, radiusZ = radiusX): THREE.Mesh {
  const m = new THREE.Mesh(shadowGeo, mat);
  m.scale.set(radiusX, 1, radiusZ);
  m.position.y = 0.025;
  m.renderOrder = 1;
  return m;
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  backpack: THREE.Mesh;
  heldSlot: THREE.Group;
  hitMats: THREE.MeshStandardMaterial[];
  baseColors: number[];
  setHeldItem: (itemId: ItemId | null) => void;
}

function buildHumanoid(opts: {
  skin: number;
  shirt: number;
  pants: number;
  hair: number;
  eyeColor: number;
  scale?: number;
  broad?: number;
  hunch?: number;
  hasBackpack?: boolean;
  isZombie?: boolean;
  profession?: Zombie['profession'];
  shadowMat: THREE.Material;
}): CharacterRig {
  const root = new THREE.Group();
  const s = opts.scale ?? 1;
  const broad = opts.broad ?? 1;
  const hitMats: THREE.MeshStandardMaterial[] = [];
  const baseColors: number[] = [];

  const trackMat = (hex: number, rough = 0.88, metal = 0.04, emissive = 0x000000, ei = 0) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei });
    hitMats.push(m);
    baseColors.push(hex);
    return m;
  };

  root.add(makeContactShadow(opts.shadowMat, 0.55 * s * broad, 0.45 * s));

  const body = new THREE.Group();
  body.scale.set(s, s, s);
  root.add(body);

  const skinMat = trackMat(opts.skin, 0.84, 0.02);
  const shirtMat = trackMat(opts.shirt, 0.93, 0.02);
  const pantsMat = trackMat(opts.pants, 0.95, 0.02);
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.9, metalness: 0.08 });
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hair, roughness: 0.95, metalness: 0.0 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: opts.eyeColor,
    emissive: opts.isZombie ? opts.eyeColor : 0x000000,
    emissiveIntensity: opts.isZombie ? 0.65 : 0,
    roughness: 0.4,
  });

  // Legs (pivoted at hip y=0.82)
  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.18 * broad, 0.72, 0.2), pantsMat);
    thigh.position.y = -0.36;
    thigh.castShadow = true;
    leg.add(thigh);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19 * broad, 0.14, 0.28), bootMat);
    boot.position.set(0, -0.75, 0.05);
    boot.castShadow = true;
    leg.add(boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.14 * broad);
  const rightLeg = makeLeg(0.14 * broad);
  body.add(leftLeg, rightLeg);

  // Torso (hunched forward slightly for zombies)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.82, 0);
  torsoGroup.rotation.x = opts.hunch ?? 0;
  body.add(torsoGroup);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5 * broad, 0.62, 0.26), shirtMat);
  chest.position.y = 0.31;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torsoGroup.add(chest);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.52 * broad, 0.08, 0.28), bootMat);
  belt.position.y = 0.06;
  torsoGroup.add(belt);

  // Backpack (hidden unless equipped)
  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.36 * broad, 0.46, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x3b3326, roughness: 0.94, metalness: 0.04 })
  );
  backpack.position.set(0, 0.33, -0.22);
  backpack.castShadow = true;
  backpack.visible = Boolean(opts.hasBackpack);
  torsoGroup.add(backpack);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.68, opts.isZombie ? 0.05 : 0);
  torsoGroup.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 8), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.24), skinMat);
  skull.position.y = 0.19;
  skull.castShadow = true;
  head.add(skull);

  const hairMesh = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.1, 0.255), hairMat);
  hairMesh.position.set(0, 0.3, -0.01);
  head.add(hairMesh);

  // Profession helmets/caps for worker zombies
  if (opts.profession === 'police') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.1, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a2639, roughness: 0.78 }));
    cap.position.set(0, 0.33, 0.03);
    head.add(cap);
  } else if (opts.profession === 'firefighter') {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0x6b201b, roughness: 0.52, metalness: 0.25 }));
    helm.position.set(0, 0.34, 0);
    head.add(helm);
  } else if (opts.profession === 'military') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x2e3b28, roughness: 0.75 }));
    helm.position.set(0, 0.26, 0);
    head.add(helm);
  }

  // Sunken dark eyes (small glowing crimson/pale glint on zombies)
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.02), eyeMat);
  eyeL.position.set(-0.055, 0.21, 0.122);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.055;
  head.add(eyeL, eyeR);

  // Arms (pivoted at shoulder)
  const makeArm = (xOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 0.54, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14 * broad, 0.32, 0.15), shirtMat);
    sleeve.position.y = -0.16;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.12 * broad, 0.3, 0.13), skinMat);
    forearm.position.y = -0.44;
    forearm.castShadow = true;
    arm.add(forearm);
    if (opts.isZombie) {
      arm.rotation.x = -Math.PI * 0.42;
    }
    return arm;
  };
  const leftArm = makeArm(-0.33 * broad);
  const rightArm = makeArm(0.33 * broad);
  torsoGroup.add(leftArm, rightArm);

  const heldSlot = new THREE.Group();
  heldSlot.position.set(0, -0.58, 0.08);
  rightArm.add(heldSlot);

  let lastItem: ItemId | null = null;
  const setHeldItem = (itemId: ItemId | null) => {
    if (itemId === lastItem) return;
    lastItem = itemId;
    while (heldSlot.children.length > 0) {
      heldSlot.remove(heldSlot.children[0]);
    }
    if (!itemId) return;
    const metalM = new THREE.MeshStandardMaterial({ color: 0x62676e, roughness: 0.42, metalness: 0.72 });
    const woodM = new THREE.MeshStandardMaterial({ color: 0x4b3523, roughness: 0.88, metalness: 0.05 });

    if (itemId === 'flashlight') {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.24, 8), new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.5, metalness: 0.6 }));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.08;
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 8), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.8 }));
      lens.rotation.x = Math.PI / 2;
      lens.position.z = 0.2;
      heldSlot.add(barrel, lens);
    } else if (itemId === 'pistol') {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), metalM);
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.24), new THREE.MeshStandardMaterial({ color: 0x1f2329, roughness: 0.38, metalness: 0.82 }));
      slide.position.set(0, 0.06, 0.08);
      heldSlot.add(grip, slide);
    } else if (itemId === 'rifle' || itemId === 'crossbow') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.58), woodM);
      stock.position.set(0, 0.02, 0.18);
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.42), metalM);
      barrel.position.set(0, 0.05, 0.42);
      heldSlot.add(stock, barrel);
      if (itemId === 'crossbow') {
        const limb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.05), metalM);
        limb.position.set(0, 0.04, 0.44);
        heldSlot.add(limb);
      }
    } else if (itemId === 'sledgehammer') {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.84, 7), woodM);
      handle.rotation.x = Math.PI / 2 - 0.32;
      handle.position.set(0, 0.08, 0.28);
      const headM = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.55, metalness: 0.82 }));
      headM.position.set(0, 0.2, 0.62);
      const capL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.17), new THREE.MeshStandardMaterial({ color: 0x6b2824, roughness: 0.65, metalness: 0.5 }));
      capL.position.set(-0.12, 0.2, 0.62);
      const capR = capL.clone();
      capR.position.x = 0.12;
      heldSlot.add(handle, headM, capL, capR);
    } else if (itemId === 'axe' || itemId === 'reinforced_axe' || itemId === 'pickaxe' || itemId === 'hammer' || itemId === 'spiked_bat' || itemId === 'crowbar') {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.62, 6), itemId === 'crowbar' ? metalM : woodM);
      handle.rotation.x = Math.PI / 2 - 0.35;
      handle.position.set(0, 0.05, 0.2);
      const headM = new THREE.Mesh(
        new THREE.BoxGeometry(itemId === 'hammer' ? 0.12 : 0.04, itemId === 'axe' || itemId === 'reinforced_axe' ? 0.16 : 0.08, 0.16),
        metalM
      );
      headM.position.set(0, 0.16, 0.46);
      heldSlot.add(handle, headM);
    } else {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.045, 0.26), metalM);
      blade.position.set(0, 0.02, 0.12);
      heldSlot.add(blade);
    }
  };

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    backpack,
    heldSlot,
    hitMats,
    baseColors,
    setHeldItem,
  };
}

export function createPlayerRig(mats: MaterialLib): CharacterRig {
  return buildHumanoid({
    skin: 0x9c8270,
    shirt: 0x3f4a42,
    pants: 0x26292e,
    hair: 0x211b17,
    eyeColor: 0x111111,
    scale: 1.02,
    shadowMat: mats.contactShadow,
  });
}

export function createZombieRig(z: Zombie, mats: MaterialLib): CharacterRig {
  const skinHex = new THREE.Color(z.skinColor).getHex();
  const shirtHex = new THREE.Color(z.shirtColor).getHex();
  const hairHex = new THREE.Color(z.hairColor).getHex();
  const isMutant = z.kind === 'mutant';
  return buildHumanoid({
    skin: skinHex,
    shirt: shirtHex,
    pants: 0x1e1f22,
    hair: hairHex,
    eyeColor: isMutant ? 0xdc2626 : z.kind === 'worker' ? 0xcbd5e1 : 0x991b1b,
    scale: isMutant ? 1.38 : 1.0,
    broad: isMutant ? 1.4 : 1.0,
    hunch: isMutant ? 0.34 : 0.22,
    isZombie: true,
    profession: z.profession,
    shadowMat: mats.contactShadow,
  });
}

export function createSurvivorRig(s: Survivor, mats: MaterialLib): CharacterRig {
  return buildHumanoid({
    skin: 0x987d6b,
    shirt: new THREE.Color(s.shirtColor).getHex(),
    pants: 0x282c30,
    hair: new THREE.Color(s.hairColor).getHex(),
    eyeColor: 0x141414,
    scale: 0.99,
    hasBackpack: s.recruited,
    shadowMat: mats.contactShadow,
  });
}

export interface VehicleRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
}

export function createVehicleRig(p: WorldProp, mats: MaterialLib): VehicleRig {
  const root = new THREE.Group();
  root.position.set(toWx(p.x), 0, toWz(p.y));
  root.rotation.y = -(p.vehicleAngle ?? 0);

  const vt = p.vehicleType ?? 'sedan';
  const isTruck = vt === 'cargo_truck';
  const isVan = vt === 'van' || vt === 'ambulance';
  const isPickup = vt === 'pickup';
  const isPolice = vt === 'police_car';
  const isAmb = vt === 'ambulance';

  const len = isTruck ? 7.0 : isVan ? 5.2 : isPickup ? 4.9 : 4.5;
  const wid = isTruck ? 2.45 : isVan ? 2.15 : 1.98;
  const baseCol = isAmb ? 0x6f7370 : isPolice ? 0x1f252e : new THREE.Color(p.vehicleColor ?? '#3b4248').getHex();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: baseCol,
    roughness: 0.62,
    metalness: 0.38,
  });

  root.add(makeContactShadow(mats.contactShadow, len * 0.55, wid * 0.65));

  // Lower chassis
  const hull = new THREE.Mesh(new THREE.BoxGeometry(len, 0.72, wid), bodyMat);
  hull.position.y = 0.72;
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // Cabin / cargo bay
  if (isTruck) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.35, wid - 0.1), bodyMat);
    cab.position.set(len * 0.5 - 1.15, 1.65, 0);
    cab.castShadow = true;
    root.add(cab);
    const box = new THREE.Mesh(new THREE.BoxGeometry(4.55, 2.05, wid), mats.metal);
    box.position.set(-0.95, 2.05, 0);
    box.castShadow = true;
    box.receiveShadow = true;
    root.add(box);
  } else if (isVan) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(len - 0.5, 1.32, wid - 0.08), isAmb ? mats.ambulanceCross : bodyMat);
    bay.position.set(-0.22, 1.68, 0);
    bay.castShadow = true;
    bay.receiveShadow = true;
    root.add(bay);
  } else if (isPickup) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.92, wid - 0.18), bodyMat);
    cab.position.set(0.55, 1.48, 0);
    cab.castShadow = true;
    root.add(cab);
    const bedSideL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.14), bodyMat);
    bedSideL.position.set(-1.35, 1.24, wid * 0.46);
    const bedSideR = bedSideL.clone();
    bedSideR.position.z = -wid * 0.46;
    const bedBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, wid), bodyMat);
    bedBack.position.set(-2.35, 1.24, 0);
    root.add(bedSideL, bedSideR, bedBack);
  } else {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, wid - 0.22), bodyMat);
    cab.position.set(-0.15, 1.42, 0);
    cab.castShadow = true;
    root.add(cab);
  }

  // Windshield & bumpers
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, wid - 0.34), mats.glass);
  windshield.position.set(isTruck ? len * 0.5 - 0.15 : isVan ? 1.55 : 0.95, isTruck ? 1.8 : 1.42, 0);
  windshield.rotation.z = 0.24;
  root.add(windshield);

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, wid + 0.04), mats.metalDark);
  bumperF.position.set(len * 0.5 + 0.04, 0.46, 0);
  const bumperB = bumperF.clone();
  bumperB.position.x = -len * 0.5 - 0.04;
  root.add(bumperF, bumperB);

  // Headlights (dim cracked glass)
  const hlMat = new THREE.MeshStandardMaterial({ color: 0x8b8672, roughness: 0.4, metalness: 0.2 });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.32), hlMat);
  hlL.position.set(len * 0.5 + 0.02, 0.76, wid * 0.34);
  const hlR = hlL.clone();
  hlR.position.z = -wid * 0.34;
  root.add(hlL, hlR);

  // Police/Ambulance lightbar
  if (isPolice || isAmb) {
    const barRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0x991b1b, emissiveIntensity: 0.35, roughness: 0.35 })
    );
    barRed.position.set(isAmb ? 1.15 : -0.1, isAmb ? 2.42 : 1.88, 0.3);
    const barBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, emissive: 0x1d4ed8, emissiveIntensity: 0.28, roughness: 0.35 })
    );
    barBlue.position.set(isAmb ? 1.15 : -0.1, isAmb ? 2.42 : 1.88, -0.3);
    root.add(barRed, barBlue);
  }

  // 4 removable wheels
  const wheelGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.26, 12);
  wheelGeo.rotateX(Math.PI / 2);
  const wxOff = len * 0.33;
  const wzOff = wid * 0.48;
  const wheels: THREE.Mesh[] = [];
  for (const [wx, wz] of [
    [wxOff, wzOff],
    [wxOff, -wzOff],
    [-wxOff, wzOff],
    [-wxOff, -wzOff],
  ]) {
    const wheel = new THREE.Mesh(wheelGeo, mats.tire);
    wheel.position.set(wx, 0.39, wz);
    wheel.castShadow = true;
    wheel.visible = !p.tiresTaken;
    root.add(wheel);
    wheels.push(wheel);
  }

  return { root, wheels };
}

export interface DoorRig {
  door: DoorObj;
  pivot: THREE.Group;
  panel: THREE.Mesh;
  brokenStub: THREE.Group;
  currentAngle: number;
}

export interface BuildingRig {
  building: Building;
  root: THREE.Group;
  roof: THREE.Group;
  roofMats: THREE.MeshStandardMaterial[];
  doors: DoorRig[];
  furnitureMeshes: Map<string, THREE.Object3D>;
  forgeFlame?: THREE.Mesh;
  tvScreen?: THREE.Mesh;
  specialLight?: THREE.PointLight;
  centerWx: number;
  centerWz: number;
}

function buildFurnitureMesh(f: FurnitureObj, mats: MaterialLib): { obj: THREE.Group; flame?: THREE.Mesh; tvScreen?: THREE.Mesh } {
  const g = new THREE.Group();
  const fw = Math.max(0.4, f.w * SCALE);
  const fd = Math.max(0.4, f.h * SCALE);
  g.position.set(toWx(f.x + f.w * 0.5), 0.04, toWz(f.y + f.h * 0.5));

  let flame: THREE.Mesh | undefined;
  let tvScreen: THREE.Mesh | undefined;

  const box = (w: number, h: number, d: number, m: THREE.Material, y: number, x = 0, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  switch (f.kind) {
    case 'bed':
      box(fw, 0.32, fd, mats.woodDark, 0.16);
      box(fw * 0.9, 0.24, fd * 0.88, mats.clothOlive, 0.42);
      box(fw * 0.26, 0.14, fd * 0.65, mats.clothTan, 0.56, -fw * 0.3, 0);
      break;
    case 'sofa':
      box(fw, 0.42, fd, new THREE.MeshStandardMaterial({ color: 0x4d2224, roughness: 0.95 }), 0.21);
      box(fw, 0.42, fd * 0.25, new THREE.MeshStandardMaterial({ color: 0x3b1819, roughness: 0.95 }), 0.56, 0, -fd * 0.36);
      break;
    case 'fridge':
      box(fw * 0.9, 1.85, fd * 0.9, new THREE.MeshStandardMaterial({ color: 0x62676b, roughness: 0.55, metalness: 0.35 }), 0.925);
      break;
    case 'gurney':
      box(fw * 0.9, 0.14, fd * 0.86, new THREE.MeshStandardMaterial({ color: 0x676d72, roughness: 0.8 }), 0.72);
      box(0.08, 0.68, 0.08, mats.metal, 0.34, -fw * 0.38, -fd * 0.34);
      box(0.08, 0.68, 0.08, mats.metal, 0.34, fw * 0.38, -fd * 0.34);
      box(0.08, 0.68, 0.08, mats.metal, 0.34, -fw * 0.38, fd * 0.34);
      box(0.08, 0.68, 0.08, mats.metal, 0.34, fw * 0.38, fd * 0.34);
      break;
    case 'forge': {
      box(fw, 1.05, fd, mats.stone, 0.525);
      const coals = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.min(fw, fd) * 0.3, Math.min(fw, fd) * 0.36, 0.18, 10),
        new THREE.MeshStandardMaterial({ color: 0x9a3412, emissive: 0xea580c, emissiveIntensity: 1.8, roughness: 0.7 })
      );
      coals.position.y = 1.08;
      g.add(coals);
      flame = new THREE.Mesh(
        new THREE.ConeGeometry(Math.min(fw, fd) * 0.24, 0.7, 7),
        new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.86 })
      );
      flame.position.y = 1.48;
      g.add(flame);
      break;
    }
    case 'anvil':
      box(fw * 0.8, 0.32, fd * 0.6, mats.metalDark, 0.16);
      box(fw * 0.95, 0.38, fd * 0.45, mats.metal, 0.52);
      break;
    case 'blueprint_table':
      box(fw, 0.88, fd, mats.woodDark, 0.44);
      box(fw * 0.78, 0.04, fd * 0.72, new THREE.MeshStandardMaterial({ color: 0x2a4d66, emissive: 0x1e3a5f, emissiveIntensity: 0.35, roughness: 0.7 }), 0.9);
      break;
    case 'tv': {
      box(fw, 0.72, fd * 0.85, mats.metalDark, 0.95);
      tvScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(fw * 0.82, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x8fa8c2 })
      );
      tvScreen.position.set(0, 0.96, fd * 0.44);
      g.add(tvScreen);
      break;
    }
    case 'shelf':
    case 'med_shelf':
    case 'scrap_rack':
      box(fw, 1.75, fd * 0.88, f.kind === 'med_shelf' ? new THREE.MeshStandardMaterial({ color: 0x5c6266, roughness: 0.72 }) : mats.metal, 0.875);
      break;
    case 'tactical_box':
      box(fw, 0.78, fd, new THREE.MeshStandardMaterial({ color: 0x333f22, roughness: 0.82, metalness: 0.2 }), 0.39);
      break;
    case 'counter':
    case 'register':
      box(fw, 1.0, fd, mats.wood, 0.5);
      break;
    default:
      box(fw, 0.78, fd, mats.wood, 0.39);
      break;
  }

  return { obj: g, flame, tvScreen };
}

export function createBuildingRig(b: Building, mats: MaterialLib): BuildingRig {
  const root = new THREE.Group();
  const bw = b.w * SCALE;
  const bd = b.h * SCALE;
  const bx = toWx(b.x);
  const bz = toWz(b.y);
  const centerWx = bx + bw * 0.5;
  const centerWz = bz + bd * 0.5;

  // Floor slab (elevated +0.03 above terrain to avoid Z-fighting)
  const floorMat = b.type === 'hospital' || b.type === 'pharmacy' || b.type === 'supermarket' || b.type === 'kiosk' ? mats.tile : mats.wood;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.08, 0.06, bd - 0.08), floorMat);
  floor.position.set(centerWx, 0.03, centerWz);
  floor.receiveShadow = true;
  root.add(floor);

  // Exterior & interior solid walls matching exact collision segments
  const wallMat =
    b.type === 'house' || b.type === 'apartment' || b.type === 'blacksmith'
      ? mats.brick
      : b.type === 'workshop' || b.type === 'warehouse'
        ? mats.rust
        : mats.concrete;

  for (const w of b.walls) {
    const ww = Math.max(0.18, w.w * SCALE);
    const wd = Math.max(0.18, w.h * SCALE);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, WALL_HEIGHT, wd), wallMat);
    mesh.position.set(toWx(w.x) + ww * 0.5, WALL_HEIGHT * 0.5, toWz(w.y) + wd * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // Dusty cracked windows
  for (const win of b.windows) {
    const ww = Math.max(0.12, win.w * SCALE);
    const wd = Math.max(0.12, win.h * SCALE);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(ww, WINDOW_HEIGHT, wd), mats.glass);
    pane.position.set(toWx(win.x) + ww * 0.5, WINDOW_SILL + WINDOW_HEIGHT * 0.5, toWz(win.y) + wd * 0.5);
    root.add(pane);
    if (win.barred) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.04, 0.06, wd + 0.04), mats.metalDark);
      bar.position.set(pane.position.x, pane.position.y, pane.position.z);
      root.add(bar);
    }
  }

  // Real hinged rotating doors
  const doors: DoorRig[] = [];
  for (const d of b.doors) {
    const dw = Math.max(0.18, d.w * SCALE);
    const dd = Math.max(0.18, d.h * SCALE);
    const pivot = new THREE.Group();
    pivot.position.set(toWx(d.x), 0, toWz(d.y));

    const doorMat = d.welded ? mats.metal : d.locked ? mats.woodDark : mats.wood;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(dw, DOOR_HEIGHT, dd), doorMat);
    panel.position.set(dw * 0.5, DOOR_HEIGHT * 0.5, dd * 0.5);
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);

    // Door transom header above doorway up to wall height
    const header = new THREE.Mesh(new THREE.BoxGeometry(dw, WALL_HEIGHT - DOOR_HEIGHT, dd), wallMat);
    header.position.set(toWx(d.x) + dw * 0.5, DOOR_HEIGHT + (WALL_HEIGHT - DOOR_HEIGHT) * 0.5, toWz(d.y) + dd * 0.5);
    header.castShadow = true;
    root.add(header);

    // Broken splintered frame stubs
    const brokenStub = new THREE.Group();
    brokenStub.position.set(toWx(d.x), 0, toWz(d.y));
    const stubL = new THREE.Mesh(new THREE.BoxGeometry(d.horizontal ? 0.25 : dw, 0.9, d.horizontal ? dd : 0.25), mats.woodDark);
    stubL.position.set(d.horizontal ? 0.12 : dw * 0.5, 0.45, d.horizontal ? dd * 0.5 : 0.12);
    const stubR = stubL.clone();
    stubR.position.set(d.horizontal ? dw - 0.12 : dw * 0.5, 0.38, d.horizontal ? dd * 0.5 : dd - 0.12);
    brokenStub.add(stubL, stubR);
    brokenStub.visible = Boolean(d.broken);
    root.add(brokenStub);

    panel.visible = !d.broken;
    root.add(pivot);
    doors.push({ door: d, pivot, panel, brokenStub, currentAngle: 0 });
  }

  // Interior furniture
  const furnitureMeshes = new Map<string, THREE.Object3D>();
  let forgeFlame: THREE.Mesh | undefined;
  let tvScreen: THREE.Mesh | undefined;
  let specialLight: THREE.PointLight | undefined;

  for (const f of b.furniture) {
    const built = buildFurnitureMesh(f, mats);
    root.add(built.obj);
    furnitureMeshes.set(f.id, built.obj);
    if (built.flame) {
      forgeFlame = built.flame;
      specialLight = new THREE.PointLight(0xff7333, 5.2, 16, 1.45);
      specialLight.position.set(built.obj.position.x, 1.9, built.obj.position.z);
      root.add(specialLight);
    }
    if (built.tvScreen) {
      tvScreen = built.tvScreen;
      specialLight = new THREE.PointLight(0x9ec5f0, 4.8, 13.5, 1.35);
      specialLight.position.set(built.obj.position.x + 1.2, 1.65, built.obj.position.z - 1.4);
      root.add(specialLight);
    }
  }

  // Dynamic Roof (fades out in 3rd-person view when player walks inside; solid in 1st-person)
  const roof = new THREE.Group();
  const roofTint = new THREE.Color(b.roofColor).multiplyScalar(0.75);
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofTint,
    map: mats.metal.map,
    bumpMap: mats.metal.bumpMap,
    bumpScale: 0.05,
    roughness: 0.88,
    metalness: 0.25,
    transparent: true,
    opacity: 1,
  });
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.55, ROOF_THICKNESS, bd + 0.55), roofMat);
  roofSlab.position.set(centerWx, WALL_HEIGHT + ROOF_THICKNESS * 0.5, centerWz);
  roofSlab.castShadow = true;
  roofSlab.receiveShadow = true;
  roof.add(roofSlab);

  // Parapet lip for authentic urban rooftop silhouette
  const parapetMat = roofMat.clone();
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.65, 0.26, 0.26), parapetMat);
  parapet.position.set(centerWx, WALL_HEIGHT + ROOF_THICKNESS + 0.13, bz - 0.18);
  const parapetS = parapet.clone();
  parapetS.position.z = bz + bd + 0.18;
  roof.add(parapet, parapetS);

  // Blacksmith chimney
  if (b.type === 'blacksmith') {
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.8, 0.95), mats.brick);
    chimney.position.set(bx + bw * 0.25, WALL_HEIGHT + 1.0, bz + bd * 0.25);
    chimney.castShadow = true;
    roof.add(chimney);
  }

  root.add(roof);

  return {
    building: b,
    root,
    roof,
    roofMats: [roofMat, parapetMat],
    doors,
    furnitureMeshes,
    forgeFlame,
    tvScreen,
    specialLight,
    centerWx,
    centerWz,
  };
}

export interface CampsiteRig {
  site: Campsite;
  root: THREE.Group;
  flame: THREE.Mesh;
  fireLight: THREE.PointLight;
}

export function createCampsiteRig(c: Campsite, mats: MaterialLib): CampsiteRig {
  const root = new THREE.Group();

  // Tents (pitched A-frame triangular prisms)
  for (const t of c.tents) {
    const tw = t.w * SCALE;
    const td = t.h * SCALE;
    const tentGeo = new THREE.CylinderGeometry(0.08, Math.max(tw, td) * 0.58, Math.min(tw, td) * 0.95, 3);
    tentGeo.rotateZ(Math.PI / 2);
    const tent = new THREE.Mesh(
      tentGeo,
      new THREE.MeshStandardMaterial({ color: new THREE.Color(t.color).multiplyScalar(0.75), roughness: 0.95 })
    );
    tent.position.set(toWx(t.x), 0.72, toWz(t.y));
    tent.rotation.y = -t.angle;
    tent.castShadow = true;
    tent.receiveShadow = true;
    root.add(tent);
  }

  // Stone ring campfire
  const fx = toWx(c.fireX);
  const fz = toWz(c.fireY);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.14, 6, 9), mats.stone);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(fx, 0.12, fz);
  root.add(ring);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.95, 7),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 })
  );
  flame.position.set(fx, 0.52, fz);
  flame.visible = c.fireLit;
  root.add(flame);

  const fireLight = new THREE.PointLight(0xff7b2e, c.fireLit ? 3.5 : 0, 14, 1.8);
  fireLight.position.set(fx, 1.15, fz);
  root.add(fireLight);

  // Supply crate
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.72), mats.woodDark);
  crate.position.set(toWx(c.crateX), 0.325, toWz(c.crateY));
  crate.castShadow = true;
  root.add(crate);

  return { site: c, root, flame, fireLight };
}

export function createStructureRig(s: PlayerStructure, mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  const sw = Math.max(0.4, s.w * SCALE);
  const sd = Math.max(0.4, s.h * SCALE);
  g.position.set(toWx(s.x + s.w * 0.5), 0, toWz(s.y + s.h * 0.5));

  switch (s.kind) {
    case 'brick_wall': {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sw, 2.5, sd), mats.brick);
      m.position.y = 1.25;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      break;
    }
    case 'wall':
    case 'fence':
    case 'wood_door': {
      const h = s.kind === 'fence' ? 1.55 : 2.35;
      const m = new THREE.Mesh(new THREE.BoxGeometry(sw, h, sd), mats.wood);
      m.position.y = h * 0.5;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      break;
    }
    case 'metal_gate':
    case 'wire_fence': {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sw, 2.1, sd), mats.metal);
      m.position.y = 1.05;
      m.castShadow = true;
      g.add(m);
      break;
    }
    case 'campfire': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.12, 6, 8), mats.stone);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1;
      g.add(ring);
      if (s.lit !== false) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
        fl.position.y = 0.45;
        g.add(fl);
      }
      break;
    }
    case 'lantern': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6), mats.metalDark);
      pole.position.y = 1.6;
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.36, 0.32),
        new THREE.MeshBasicMaterial({ color: s.lit !== false ? 0xfde68a : 0x333333 })
      );
      lamp.position.y = 3.2;
      g.add(pole, lamp);
      break;
    }
    case 'chest': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.72, sd), mats.woodDark);
      box.position.y = 0.36;
      box.castShadow = true;
      g.add(box);
      break;
    }
    case 'roof': {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.2, sd), mats.rust);
      slab.position.y = 3.2;
      slab.castShadow = true;
      g.add(slab);
      break;
    }
    default: {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.65, sd), mats.rust);
      bar.position.y = 0.325;
      g.add(bar);
      break;
    }
  }
  return g;
}

export function createObstacleRig(o: WorldObstacle, mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  const ow = Math.max(0.4, o.w * SCALE);
  const od = Math.max(0.4, o.h * SCALE);
  g.position.set(toWx(o.x + o.w * 0.5), 0, toWz(o.y + o.h * 0.5));

  if (o.kind === 'fire_patch') {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(ow * 0.45, 1.15, 7), new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.85 }));
    fl.position.y = 0.55;
    g.add(fl);
  } else if (o.kind === 'gas_puddle') {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(ow * 0.5, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b4d22, roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.75 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.04;
    g.add(disc);
  } else if (o.kind === 'corpse_pile') {
    const pile = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.max(ow, od) * 0.38, 0), mats.blood);
    pile.scale.set(1, 0.45, 1);
    pile.position.y = 0.22;
    g.add(pile);
  } else {
    const h = o.kind === 'cracked_wall' || o.kind === 'secret_wall' || o.kind === 'metal_gate' || o.kind === 'padlock_gate' ? 2.1 : 0.85;
    const mat =
      o.kind === 'cardboard_box' || o.kind === 'dig_spot'
        ? mats.woodDark
        : o.kind === 'stone_rock' || o.kind === 'rubble_pile' || o.kind === 'cracked_wall'
          ? mats.stone
          : mats.metal;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ow, h, od), mat);
    mesh.position.y = h * 0.5;
    mesh.castShadow = h > 0.5;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

export interface PlatformRig {
  group: THREE.Group;
  chestMesh?: THREE.Group;
}

export function createPlatformRig(pl: ElevationPlatform, mats: MaterialLib): PlatformRig {
  const g = new THREE.Group();
  const pw = Math.max(0.6, pl.w * SCALE);
  const pd = Math.max(0.6, pl.h * SCALE);
  const ph = Math.max(0.35, pl.heightM);
  g.position.set(toWx(pl.x + pl.w * 0.5), 0, toWz(pl.y + pl.h * 0.5));

  if (pl.kind === 'crates') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), mats.woodDark);
    body.position.y = ph * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    // Strapping slats for stacked crate silhouette
    const slat = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.04, 0.08, pd + 0.04), mats.wood);
    slat.position.y = ph - 0.04;
    slat.receiveShadow = true;
    g.add(slat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.05, 0.06, 0.08), mats.rust);
    band.position.y = ph * 0.5;
    g.add(band);
  } else if (pl.kind === 'scaffold') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.14, pd), mats.wood);
    deck.position.y = ph - 0.07;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    const legGeo = new THREE.CylinderGeometry(0.06, 0.06, ph, 6);
    const ox = pw * 0.44;
    const oz = pd * 0.44;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, mats.rust);
        leg.position.set(sx * ox, ph * 0.5, sz * oz);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    // Cross brace bar
    const brace = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.92, 0.06, 0.06), mats.metalDark);
    brace.position.set(0, ph * 0.45, oz);
    g.add(brace);
  } else if (pl.kind === 'low_roof' || pl.kind === 'balcony') {
    const matWall = pl.kind === 'low_roof' ? mats.concrete : mats.brick;
    const base = new THREE.Mesh(new THREE.BoxGeometry(pw, ph - 0.1, pd), matWall);
    base.position.y = (ph - 0.1) * 0.5;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.1, 0.12, pd + 0.1), mats.metalDark);
    cap.position.y = ph - 0.06;
    cap.receiveShadow = true;
    g.add(cap);
    // Low weathered edge lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.06, 0.18, 0.1), mats.rust);
    lip.position.set(0, ph + 0.06, pd * 0.5);
    g.add(lip);
  } else {
    // low_wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), mats.concrete);
    wall.position.y = ph * 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);
  }

  let chestMesh: THREE.Group | undefined;
  if (pl.chest) {
    chestMesh = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.46), mats.woodDark);
    box.position.y = 0.21;
    box.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.5), mats.rust);
    lid.position.y = 0.44;
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.08, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xd9a05b })
    );
    beacon.position.set(0, 0.28, 0.25);
    chestMesh.add(box, lid, beacon);
    chestMesh.position.set(0, ph, 0);
    chestMesh.visible = !pl.chest.looted;
    g.add(chestMesh);
  }

  return { group: g, chestMesh };
}

export function createLowPassageRig(lp: LowPassage, mats: MaterialLib): THREE.Group {
  const g = new THREE.Group();
  const lw = Math.max(0.8, lp.w * SCALE);
  const ld = Math.max(0.8, lp.h * SCALE);
  const topH = Math.max(1.8, lp.topHeightM);
  const gapH = Math.max(0.85, lp.clearanceM);
  const lintelH = Math.max(0.4, topH - gapH);
  g.position.set(toWx(lp.x + lp.w * 0.5), 0, toWz(lp.y + lp.h * 0.5));

  const isWideX = lw >= ld;
  const overheadMat = lp.kind === 'raised_gate' ? mats.rust : lp.kind === 'vent_duct' ? mats.metal : mats.concrete;

  // Overhead low barrier forcing player to crouch
  const overhead = new THREE.Mesh(new THREE.BoxGeometry(lw, lintelH, ld), overheadMat);
  overhead.position.y = gapH + lintelH * 0.5;
  overhead.castShadow = true;
  overhead.receiveShadow = true;
  g.add(overhead);

  // Subtle dark warning stripe along the lower rim so players read "crouch gap" cleanly in horror lighting
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(lw + 0.06, 0.08, ld + 0.06),
    new THREE.MeshStandardMaterial({ color: 0x7c5a29, roughness: 0.72, metalness: 0.2 })
  );
  stripe.position.y = gapH + 0.04;
  g.add(stripe);

  // Side support pillars framing the crouch tunnel
  const pillarW = 0.24;
  if (isWideX) {
    const pGeo = new THREE.BoxGeometry(pillarW, topH, ld + 0.08);
    const pL = new THREE.Mesh(pGeo, mats.metalDark);
    pL.position.set(-lw * 0.5 + pillarW * 0.5, topH * 0.5, 0);
    const pR = pL.clone();
    pR.position.x = lw * 0.5 - pillarW * 0.5;
    pL.castShadow = true;
    pR.castShadow = true;
    g.add(pL, pR);
  } else {
    const pGeo = new THREE.BoxGeometry(lw + 0.08, topH, pillarW);
    const pF = new THREE.Mesh(pGeo, mats.metalDark);
    pF.position.set(0, topH * 0.5, -ld * 0.5 + pillarW * 0.5);
    const pB = pF.clone();
    pB.position.z = ld * 0.5 - pillarW * 0.5;
    pF.castShadow = true;
    pB.castShadow = true;
    g.add(pF, pB);
  }

  return g;
}

export interface BreakableWallRig {
  group: THREE.Group;
  solidMesh: THREE.Mesh;
  lintelMesh: THREE.Mesh;
  rubbleGroup: THREE.Group;
  crackMeshes: THREE.Mesh[];
  lastBroken: boolean;
  lastHpRatio: number;
}

export function createBreakableWallRig(bw: BreakableWall, mats: MaterialLib): BreakableWallRig {
  const g = new THREE.Group();
  const ww = Math.max(0.45, bw.w * SCALE);
  const wd = Math.max(0.45, bw.h * SCALE);
  const wh = 2.65;
  g.position.set(toWx(bw.x + bw.w * 0.5), 0, toWz(bw.y + bw.h * 0.5));

  const wallMat =
    bw.kind === 'cracked_brick'
      ? mats.brick.clone()
      : bw.kind === 'drywall'
        ? mats.concrete.clone()
        : mats.stone.clone();
  if (bw.kind === 'drywall') {
    (wallMat as THREE.MeshStandardMaterial).color.setHex(0x888176);
  } else if (bw.kind === 'weak_wall') {
    (wallMat as THREE.MeshStandardMaterial).color.setHex(0x635b53);
  }

  const solidMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), wallMat);
  solidMesh.position.y = wh * 0.5;
  solidMesh.castShadow = true;
  solidMesh.receiveShadow = true;
  g.add(solidMesh);

  // Diagonal fracture lines (dark charcoal gashes visible as cracks intensify on hit)
  const crackMat = new THREE.MeshBasicMaterial({ color: 0x161214 });
  const crackMeshes: THREE.Mesh[] = [];
  const isThinX = ww < wd;
  for (let i = 0; i < 4; i++) {
    const len = 0.75 + i * 0.25;
    const cm = new THREE.Mesh(
      new THREE.BoxGeometry(isThinX ? ww + 0.06 : len, 0.09, isThinX ? len : wd + 0.06),
      crackMat
    );
    cm.position.set(isThinX ? 0 : (i - 1.5) * 0.45, 0.55 + i * 0.5, isThinX ? (i - 1.5) * 0.45 : 0);
    cm.rotation.z = isThinX ? 0 : (i % 2 === 0 ? 0.55 : -0.62);
    cm.rotation.x = isThinX ? (i % 2 === 0 ? 0.55 : -0.62) : 0;
    cm.visible = i < 2; // show subtle initial cracks so player knows it's smashable!
    g.add(cm);
    crackMeshes.push(cm);
  }

  // Top lintel kept after breaking when openingType === 'low_crouch'
  const lintelMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wh - 1.06, wd), wallMat);
  lintelMesh.position.y = 1.06 + (wh - 1.06) * 0.5;
  lintelMesh.castShadow = true;
  lintelMesh.visible = false;
  g.add(lintelMesh);

  // Rubble debris pile shown once broken
  const rubbleGroup = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (i % 2) * 0.08, 0), wallMat);
    chunk.position.set((i - 2) * 0.32 * (isThinX ? 0.5 : 1), 0.14, (i - 2) * 0.32 * (isThinX ? 1 : 0.5));
    chunk.scale.set(1.2, 0.65, 1);
    rubbleGroup.add(chunk);
  }
  rubbleGroup.visible = false;
  g.add(rubbleGroup);

  const ratio = bw.maxHp > 0 ? bw.hp / bw.maxHp : 0;
  solidMesh.visible = !bw.broken;
  lintelMesh.visible = bw.broken && bw.openingType === 'low_crouch';
  rubbleGroup.visible = bw.broken;

  return {
    group: g,
    solidMesh,
    lintelMesh,
    rubbleGroup,
    crackMeshes,
    lastBroken: bw.broken,
    lastHpRatio: ratio,
  };
}

