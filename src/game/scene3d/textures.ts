import * as THREE from 'three';

export interface TextureBundle {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  tileMap: THREE.CanvasTexture;
  tileBump: THREE.CanvasTexture;
  dirtMap: THREE.CanvasTexture;
  mudMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  ambulanceCross: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  ceilingBump: THREE.CanvasTexture;
  interiorWallMap: THREE.CanvasTexture;
  bloodDecalMap: THREE.CanvasTexture;
  smokeMap: THREE.CanvasTexture;
  foliageCutoutMap: THREE.CanvasTexture;
  puddleMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seeded(n: number): () => number {
  let s = n >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = Math.min(8, maxAniso);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function addNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  rng: () => number,
  alpha: number,
  darkOnly = false
): void {
  for (let i = 0; i < size * 18; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 3.5;
    const v = darkOnly ? Math.floor(rng() * 60) : Math.floor(rng() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * (0.4 + rng() * 0.6)})`;
    ctx.fillRect(x, y, w, w);
  }
}

export function createProceduralTextures(maxAniso: number): TextureBundle {
  const list: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    list.push(t);
    return t;
  };

  // 1. Dirty cracked asphalt
  const [ac, actx] = makeCanvas(256);
  const [abc, abctx] = makeCanvas(256);
  {
    const rng = seeded(101);
    actx.fillStyle = '#25272b';
    actx.fillRect(0, 0, 256, 256);
    abctx.fillStyle = '#808080';
    abctx.fillRect(0, 0, 256, 256);
    addNoise(actx, 256, rng, 0.22);
    addNoise(abctx, 256, rng, 0.35);
    // Oil stains & wet dark puddles
    for (let i = 0; i < 6; i++) {
      const px = rng() * 256;
      const py = rng() * 256;
      const r = 18 + rng() * 38;
      const g = actx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, 'rgba(10,12,15,0.48)');
      g.addColorStop(1, 'rgba(10,12,15,0)');
      actx.fillStyle = g;
      actx.beginPath();
      actx.arc(px, py, r, 0, Math.PI * 2);
      actx.fill();
    }
    // Cracks
    actx.strokeStyle = 'rgba(8,8,10,0.72)';
    abctx.strokeStyle = '#202020';
    for (let i = 0; i < 10; i++) {
      let cx = rng() * 256;
      let cy = rng() * 256;
      actx.lineWidth = 1 + rng() * 1.4;
      abctx.lineWidth = 2;
      actx.beginPath();
      abctx.beginPath();
      actx.moveTo(cx, cy);
      abctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rng() - 0.5) * 44;
        cy += (rng() - 0.5) * 44;
        actx.lineTo(cx, cy);
        abctx.lineTo(cx, cy);
      }
      actx.stroke();
      abctx.stroke();
    }
  }
  const asphaltMap = track(finalizeTex(ac, true, maxAniso, 1, 1));
  const asphaltBump = track(finalizeTex(abc, false, maxAniso, 1, 1));

  // 2. Broken concrete sidewalk
  const [sc, sctx] = makeCanvas(256);
  const [sbc, sbctx] = makeCanvas(256);
  {
    const rng = seeded(202);
    sctx.fillStyle = '#474643';
    sctx.fillRect(0, 0, 256, 256);
    sbctx.fillStyle = '#909090';
    sbctx.fillRect(0, 0, 256, 256);
    addNoise(sctx, 256, rng, 0.16);
    addNoise(sbctx, 256, rng, 0.25);
    // Slab grid
    sctx.strokeStyle = '#22211e';
    sbctx.strokeStyle = '#252525';
    sctx.lineWidth = 3;
    sbctx.lineWidth = 4;
    for (let k = 0; k <= 256; k += 64) {
      sctx.beginPath();
      sctx.moveTo(k, 0);
      sctx.lineTo(k, 256);
      sctx.moveTo(0, k);
      sctx.lineTo(256, k);
      sctx.stroke();
      sbctx.beginPath();
      sbctx.moveTo(k, 0);
      sbctx.lineTo(k, 256);
      sbctx.moveTo(0, k);
      sbctx.lineTo(256, k);
      sbctx.stroke();
    }
    // Moss & dirt stains along seams
    for (let i = 0; i < 14; i++) {
      const mx = Math.floor(rng() * 4) * 64;
      const my = rng() * 256;
      sctx.fillStyle = `rgba(48, 56, 36, ${0.22 + rng() * 0.25})`;
      sctx.fillRect(mx - 6, my, 12, 8 + rng() * 26);
    }
  }
  const sidewalkMap = track(finalizeTex(sc, true, maxAniso, 1, 1));
  const sidewalkBump = track(finalizeTex(sbc, false, maxAniso, 1, 1));

  // 3. Dry olive / swamp grass
  const [gc, gctx] = makeCanvas(256);
  const [gbc, gbctx] = makeCanvas(256);
  {
    const rng = seeded(303);
    gctx.fillStyle = '#363c2d';
    gctx.fillRect(0, 0, 256, 256);
    gbctx.fillStyle = '#707070';
    gbctx.fillRect(0, 0, 256, 256);
    // Mud & dead grass patches
    for (let i = 0; i < 24; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const r = 14 + rng() * 40;
      const g = gctx.createRadialGradient(x, y, 2, x, y, r);
      const isMud = i % 3 === 0;
      g.addColorStop(0, isMud ? 'rgba(46, 38, 28, 0.55)' : 'rgba(62, 68, 42, 0.48)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      gctx.fillStyle = g;
      gctx.beginPath();
      gctx.arc(x, y, r, 0, Math.PI * 2);
      gctx.fill();
    }
    // Grass blade strokes
    for (let i = 0; i < 900; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const shade = Math.floor(rng() * 30);
      gctx.fillStyle = `rgb(${44 + shade},${52 + shade},${34 + Math.floor(shade * 0.6)})`;
      gctx.fillRect(x, y, 2, 4 + rng() * 4);
      gbctx.fillStyle = rng() > 0.5 ? '#9f9f9f' : '#555555';
      gbctx.fillRect(x, y, 2, 3);
    }
  }
  const grassMap = track(finalizeTex(gc, true, maxAniso, 64, 64));
  const grassBump = track(finalizeTex(gbc, false, maxAniso, 64, 64));

  // 4. Weathered old brick
  const [bc, bctx] = makeCanvas(256);
  const [bbc, bbctx] = makeCanvas(256);
  {
    const rng = seeded(404);
    bctx.fillStyle = '#2d2825';
    bctx.fillRect(0, 0, 256, 256);
    bbctx.fillStyle = '#303030';
    bbctx.fillRect(0, 0, 256, 256);
    const bh = 24;
    const bw = 56;
    for (let row = 0; row < 12; row++) {
      const oy = row * bh;
      const ox = (row % 2) * (bw * 0.5);
      for (let col = -1; col < 6; col++) {
        const x = col * bw + ox;
        const t = rng();
        const r = Math.floor(72 + t * 28);
        const g = Math.floor(42 + t * 18);
        const b = Math.floor(36 + t * 14);
        bctx.fillStyle = `rgb(${r},${g},${b})`;
        bctx.fillRect(x + 2, oy + 2, bw - 4, bh - 4);
        bbctx.fillStyle = '#c8c8c8';
        bbctx.fillRect(x + 2, oy + 2, bw - 4, bh - 4);
        // Soot/damp drip
        if (rng() > 0.72) {
          bctx.fillStyle = 'rgba(15,14,12,0.38)';
          bctx.fillRect(x + 2, oy + 2, bw - 4, bh - 4);
        }
      }
    }
    addNoise(bctx, 256, rng, 0.14, true);
  }
  const brickMap = track(finalizeTex(bc, true, maxAniso, 4, 2));
  const brickBump = track(finalizeTex(bbc, false, maxAniso, 4, 2));

  // 5. Dirty plaster / concrete wall
  const [cc, cctx] = makeCanvas(256);
  const [cbc, cbctx] = makeCanvas(256);
  {
    const rng = seeded(505);
    cctx.fillStyle = '#4e4f4c';
    cctx.fillRect(0, 0, 256, 256);
    cbctx.fillStyle = '#858585';
    cbctx.fillRect(0, 0, 256, 256);
    addNoise(cctx, 256, rng, 0.22);
    addNoise(cbctx, 256, rng, 0.28);
    // Vertical damp streaks
    for (let i = 0; i < 16; i++) {
      const sx = rng() * 256;
      const g = cctx.createLinearGradient(sx, 0, sx, 160 + rng() * 96);
      g.addColorStop(0, 'rgba(20, 22, 18, 0.45)');
      g.addColorStop(1, 'rgba(20, 22, 18, 0)');
      cctx.fillStyle = g;
      cctx.fillRect(sx, 0, 6 + rng() * 14, 256);
    }
    // Cracks
    cctx.strokeStyle = 'rgba(18,16,16,0.55)';
    cctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      let cx = rng() * 256;
      let cy = rng() * 256;
      cctx.beginPath();
      cctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (rng() - 0.5) * 40;
        cy += rng() * 35;
        cctx.lineTo(cx, cy);
      }
      cctx.stroke();
    }
  }
  const concreteMap = track(finalizeTex(cc, true, maxAniso, 3, 1.5));
  const concreteBump = track(finalizeTex(cbc, false, maxAniso, 3, 1.5));

  // 6. Worn dark wood planks
  const [wc, wctx] = makeCanvas(256);
  const [wbc, wbctx] = makeCanvas(256);
  {
    const rng = seeded(606);
    wctx.fillStyle = '#3c2b1e';
    wctx.fillRect(0, 0, 256, 256);
    wbctx.fillStyle = '#808080';
    wbctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) {
      const y = i * 32;
      const shade = Math.floor((rng() - 0.5) * 18);
      wctx.fillStyle = `rgb(${58 + shade},${41 + shade},${28 + Math.floor(shade * 0.7)})`;
      wctx.fillRect(0, y + 1, 256, 30);
      wctx.fillStyle = '#1b120b';
      wctx.fillRect(0, y, 256, 2);
      wbctx.fillStyle = '#252525';
      wbctx.fillRect(0, y, 256, 2);
      // Grain lines
      wctx.fillStyle = 'rgba(20,12,6,0.28)';
      for (let g = 0; g < 6; g++) {
        wctx.fillRect(0, y + 4 + rng() * 22, 256, 1.2);
      }
    }
    addNoise(wctx, 256, rng, 0.14, true);
  }
  const woodMap = track(finalizeTex(wc, true, maxAniso, 3, 3));
  const woodBump = track(finalizeTex(wbc, false, maxAniso, 3, 3));

  // 7. Rusted corrugated sheet metal
  const [mc, mctx] = makeCanvas(256);
  const [mbc, mbctx] = makeCanvas(256);
  {
    const rng = seeded(707);
    mctx.fillStyle = '#3a3c40';
    mctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      const grad = mctx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, '#2c2f33');
      grad.addColorStop(0.5, '#4b4e52');
      grad.addColorStop(1, '#26282c');
      mctx.fillStyle = grad;
      mctx.fillRect(x, 0, 16, 256);

      const bg = mbctx.createLinearGradient(x, 0, x + 16, 0);
      bg.addColorStop(0, '#303030');
      bg.addColorStop(0.5, '#d8d8d8');
      bg.addColorStop(1, '#303030');
      mbctx.fillStyle = bg;
      mbctx.fillRect(x, 0, 16, 256);
    }
    // Rust patches
    for (let i = 0; i < 20; i++) {
      const rx = rng() * 256;
      const ry = rng() * 256;
      const rr = 12 + rng() * 34;
      const g = mctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
      g.addColorStop(0, 'rgba(98, 44, 24, 0.72)');
      g.addColorStop(0.6, 'rgba(72, 32, 18, 0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.arc(rx, ry, rr, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  const metalMap = track(finalizeTex(mc, true, maxAniso, 2, 2));
  const metalBump = track(finalizeTex(mbc, false, maxAniso, 2, 2));

  // 8. Stained interior tile floor
  const [tc, tctx] = makeCanvas(256);
  const [tbc, tbctx] = makeCanvas(256);
  {
    const rng = seeded(808);
    tctx.fillStyle = '#3f423e';
    tctx.fillRect(0, 0, 256, 256);
    tbctx.fillStyle = '#909090';
    tbctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const alt = (r + c) % 2 === 0;
        const j = Math.floor((rng() - 0.5) * 14);
        tctx.fillStyle = alt
          ? `rgb(${68 + j},${70 + j},${66 + j})`
          : `rgb(${48 + j},${50 + j},${48 + j})`;
        tctx.fillRect(c * 32 + 1, r * 32 + 1, 30, 30);
        tbctx.fillStyle = '#2c2c2c';
        tbctx.fillRect(c * 32, r * 32, 32, 1.5);
        tbctx.fillRect(c * 32, r * 32, 1.5, 32);
      }
    }
    // Dirt & blood drag smudge
    for (let i = 0; i < 6; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const g = tctx.createRadialGradient(x, y, 2, x, y, 26);
      g.addColorStop(0, i === 0 ? 'rgba(66,18,20,0.45)' : 'rgba(20,18,16,0.38)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      tctx.fillStyle = g;
      tctx.beginPath();
      tctx.arc(x, y, 26, 0, Math.PI * 2);
      tctx.fill();
    }
  }
  const tileMap = track(finalizeTex(tc, true, maxAniso, 3, 3));
  const tileBump = track(finalizeTex(tbc, false, maxAniso, 3, 3));

  // 9. Dirt / mud bank
  const [dc, dctx] = makeCanvas(256);
  {
    const rng = seeded(909);
    dctx.fillStyle = '#3b3126';
    dctx.fillRect(0, 0, 256, 256);
    addNoise(dctx, 256, rng, 0.25);
  }
  const dirtMap = track(finalizeTex(dc, true, maxAniso, 8, 8));
  const mudMap = track(finalizeTex(dc, true, maxAniso, 2, 2));

  // 10. Soft radial contact shadow decal
  const [shc, shctx] = makeCanvas(128);
  {
    const g = shctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    shctx.fillStyle = g;
    shctx.fillRect(0, 0, 128, 128);
  }
  const contactShadow = track(new THREE.CanvasTexture(shc));
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 11. Ambulance crimson cross decal
  const [amc, amctx] = makeCanvas(128);
  {
    amctx.fillStyle = '#6c706e';
    amctx.fillRect(0, 0, 128, 128);
    amctx.fillStyle = '#6e1d1d';
    amctx.fillRect(48, 22, 32, 84);
    amctx.fillRect(22, 48, 84, 32);
  }
  const ambulanceCross = track(new THREE.CanvasTexture(amc));
  ambulanceCross.colorSpace = THREE.SRGBColorSpace;
  ambulanceCross.needsUpdate = true;

  // 12. Dirty stained ceiling plaster + bump (water leaks, mold, cracks)
  const [ceilC, ceilCtx] = makeCanvas(256);
  const [ceilBc, ceilBctx] = makeCanvas(256);
  {
    const rng = seeded(1212);
    ceilCtx.fillStyle = '#4e4b46';
    ceilCtx.fillRect(0, 0, 256, 256);
    ceilBctx.fillStyle = '#808080';
    ceilBctx.fillRect(0, 0, 256, 256);
    addNoise(ceilCtx, 256, rng, 0.24);
    addNoise(ceilBctx, 256, rng, 0.18);
    // Panel seam lines
    ceilCtx.strokeStyle = 'rgba(20,18,16,0.55)';
    ceilCtx.lineWidth = 3;
    for (let x = 0; x <= 256; x += 64) {
      ceilCtx.beginPath();
      ceilCtx.moveTo(x, 0);
      ceilCtx.lineTo(x, 256);
      ceilCtx.stroke();
    }
    for (let y = 0; y <= 256; y += 64) {
      ceilCtx.beginPath();
      ceilCtx.moveTo(0, y);
      ceilCtx.lineTo(256, y);
      ceilCtx.stroke();
    }
    // Yellowed water stains & damp patches
    for (let i = 0; i < 9; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const r = 18 + rng() * 44;
      const g = ceilCtx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(28,32,24,0.55)' : 'rgba(66,54,32,0.48)');
      g.addColorStop(0.7, 'rgba(42,36,28,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ceilCtx.fillStyle = g;
      ceilCtx.beginPath();
      ceilCtx.arc(x, y, r, 0, Math.PI * 2);
      ceilCtx.fill();
    }
    // Hairline cracks
    ceilCtx.strokeStyle = 'rgba(18,16,14,0.65)';
    ceilCtx.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) {
      let cx = rng() * 256;
      let cy = rng() * 256;
      ceilCtx.beginPath();
      ceilCtx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rng() - 0.5) * 32;
        cy += (rng() - 0.5) * 32;
        ceilCtx.lineTo(cx, cy);
      }
      ceilCtx.stroke();
    }
  }
  const ceilingMap = track(finalizeTex(ceilC, true, maxAniso, 2, 2));
  const ceilingBump = track(finalizeTex(ceilBc, false, maxAniso, 2, 2));

  // 13. Peeling stained interior wall texture
  const [iwc, iwctx] = makeCanvas(256);
  {
    const rng = seeded(1313);
    iwctx.fillStyle = '#534e47';
    iwctx.fillRect(0, 0, 256, 256);
    addNoise(iwctx, 256, rng, 0.2);
    // Damp rising grime near floor
    const dg = iwctx.createLinearGradient(0, 140, 0, 256);
    dg.addColorStop(0, 'rgba(20,18,14,0)');
    dg.addColorStop(1, 'rgba(20,16,12,0.58)');
    iwctx.fillStyle = dg;
    iwctx.fillRect(0, 140, 256, 116);
    // Subtle peeling streaks
    for (let i = 0; i < 14; i++) {
      iwctx.fillStyle = rng() < 0.5 ? 'rgba(34,29,24,0.28)' : 'rgba(92,86,74,0.22)';
      iwctx.fillRect(rng() * 256, rng() * 190, 8 + rng() * 24, 18 + rng() * 56);
    }
  }
  const interiorWallMap = track(finalizeTex(iwc, true, maxAniso, 2, 1));

  // 14. Blood splatter decal with clean alpha cutout
  const [blc, blctx] = makeCanvas(128);
  {
    const rng = seeded(1414);
    blctx.clearRect(0, 0, 128, 128);
    blctx.fillStyle = '#470b0f';
    for (let i = 0; i < 10; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * 26;
      const r = 10 + rng() * 18;
      blctx.beginPath();
      blctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2);
      blctx.fill();
    }
    blctx.fillStyle = '#2d0609';
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const d = 22 + rng() * 34;
      const r = 2 + rng() * 6;
      blctx.beginPath();
      blctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2);
      blctx.fill();
    }
  }
  const bloodDecalMap = track(new THREE.CanvasTexture(blc));
  bloodDecalMap.colorSpace = THREE.SRGBColorSpace;
  bloodDecalMap.needsUpdate = true;

  // 15. Soft smoke puff texture (depthWrite: false particles)
  const [smc, smctx] = makeCanvas(128);
  {
    smctx.clearRect(0, 0, 128, 128);
    const g = smctx.createRadialGradient(64, 64, 6, 64, 64, 58);
    g.addColorStop(0, 'rgba(130,130,130,0.68)');
    g.addColorStop(0.55, 'rgba(72,72,74,0.34)');
    g.addColorStop(1, 'rgba(40,40,42,0)');
    smctx.fillStyle = g;
    smctx.fillRect(0, 0, 128, 128);
  }
  const smokeMap = track(new THREE.CanvasTexture(smc));
  smokeMap.colorSpace = THREE.SRGBColorSpace;
  smokeMap.needsUpdate = true;

  // 16. Foliage / reed / weed cutout card (alphaTest: 0.4)
  const [fc, fctx] = makeCanvas(128);
  {
    const rng = seeded(1616);
    fctx.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 18; i++) {
      const bx = 18 + rng() * 92;
      const topX = bx + (rng() - 0.5) * 34;
      const h = 48 + rng() * 72;
      fctx.strokeStyle = i % 3 === 0 ? '#4d4a2d' : '#2f3a21';
      fctx.lineWidth = 5 + rng() * 5;
      fctx.lineCap = 'round';
      fctx.beginPath();
      fctx.moveTo(bx, 126);
      fctx.quadraticCurveTo((bx + topX) * 0.5, 126 - h * 0.55, topX, 126 - h);
      fctx.stroke();
    }
  }
  const foliageCutoutMap = track(new THREE.CanvasTexture(fc));
  foliageCutoutMap.colorSpace = THREE.SRGBColorSpace;
  foliageCutoutMap.needsUpdate = true;

  // 17. Murky oily asphalt puddle decal
  const [puc, puctx] = makeCanvas(128);
  {
    const rng = seeded(1717);
    puctx.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 7; i++) {
      const x = 64 + (rng() - 0.5) * 30;
      const y = 64 + (rng() - 0.5) * 26;
      const r = 20 + rng() * 24;
      const g = puctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, 'rgba(18,22,26,0.72)');
      g.addColorStop(0.75, 'rgba(28,34,38,0.45)');
      g.addColorStop(1, 'rgba(18,22,26,0)');
      puctx.fillStyle = g;
      puctx.beginPath();
      puctx.arc(x, y, r, 0, Math.PI * 2);
      puctx.fill();
    }
  }
  const puddleMap = track(new THREE.CanvasTexture(puc));
  puddleMap.colorSpace = THREE.SRGBColorSpace;
  puddleMap.needsUpdate = true;

  return {
    asphaltMap,
    asphaltBump,
    sidewalkMap,
    sidewalkBump,
    grassMap,
    grassBump,
    brickMap,
    brickBump,
    concreteMap,
    concreteBump,
    woodMap,
    woodBump,
    metalMap,
    metalBump,
    tileMap,
    tileBump,
    dirtMap,
    mudMap,
    contactShadow,
    ambulanceCross,
    ceilingMap,
    ceilingBump,
    interiorWallMap,
    bloodDecalMap,
    smokeMap,
    foliageCutoutMap,
    puddleMap,
    dispose: () => {
      for (const t of list) t.dispose();
    },
  };
}
