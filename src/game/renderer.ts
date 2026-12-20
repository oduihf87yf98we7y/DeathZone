import {
  BreakableWall,
  Bridge,
  Building,
  Campsite,
  DecorFlora,
  ElevationPlatform,
  FurnitureObj,
  GroundLoot,
  LowPassage,
  MicroZoneState,
  PlayerState,
  PlayerStructure,
  Projectile,
  SoundWave,
  Survivor,
  WaterBody,
  WorldObstacle,
  WorldProp,
  Zombie,
  ZombieFaceVariant,
  ZombieHairStyle,
} from './types';
import { FOG_CELL_SIZE, FOG_GRID_SIZE, getDoorMaxHp, ITEM_DEFS, MACRO_REGIONS, WORLD_SIZE } from './rules';
import { PlazaRect, RoadSegment } from './worldGen';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  outline: boolean;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RenderContextState {
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  timeOfDay: number;
  elapsed: number;
  strobeActive?: boolean;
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
  platforms?: ElevationPlatform[];
  lowPassages?: LowPassage[];
  breakableWalls?: BreakableWall[];
  structures: PlayerStructure[];
  groundLoot: GroundLoot[];
  zombies: Zombie[];
  survivors: Survivor[];
  projectiles: Projectile[];
  soundWaves: SoundWave[];
  player: PlayerState;
  showPlayer: boolean;
  inStealthBush?: boolean;
  particles: Particle[];
  floatingTexts: FloatingText[];
  buildPreview: {
    active: boolean;
    kind: PlayerStructure['kind'];
    x: number;
    y: number;
    valid: boolean;
  };
  interactPrompt: { text: string; x: number; y: number } | null;
}

const INK = '#181320';

export class Renderer {
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;

  constructor() {
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d')!;
  }

  private setCartoonStroke(ctx: CanvasRenderingContext2D, width = 3.2): void {
    ctx.strokeStyle = INK;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderContextState): void {
    const camX = state.cameraX + state.shakeX;
    const camY = state.cameraY + state.shakeY;
    const left = camX - width * 0.5 - 260;
    const right = camX + width * 0.5 + 260;
    const top = camY - height * 0.5 - 260;
    const bottom = camY + height * 0.5 + 260;

    ctx.save();
    ctx.fillStyle = '#333B31';
    ctx.fillRect(0, 0, width, height);

    ctx.translate(width * 0.5 - camX, height * 0.5 - camY);

    // 1. Macro-region terrain blocks
    for (const z of state.zones) {
      if (z.x + z.width < left || z.x > right || z.y + z.height < top || z.y > bottom) continue;
      const macro = MACRO_REGIONS[z.macroId];
      ctx.fillStyle = z.cleared ? '#434E3F' : macro.groundColor;
      ctx.fillRect(z.x, z.y, z.width, z.height);

      ctx.strokeStyle = 'rgba(15, 12, 20, 0.14)';
      ctx.lineWidth = 2;
      const startGx = Math.max(z.x, Math.floor(left / 160) * 160);
      const endGx = Math.min(z.x + z.width, right);
      const startGy = Math.max(z.y, Math.floor(top / 160) * 160);
      const endGy = Math.min(z.y + z.height, bottom);
      ctx.beginPath();
      for (let gx = startGx; gx <= endGx; gx += 160) {
        ctx.moveTo(gx, startGy);
        ctx.lineTo(gx, endGy);
      }
      for (let gy = startGy; gy <= endGy; gy += 160) {
        ctx.moveTo(startGx, gy);
        ctx.lineTo(endGx, gy);
      }
      ctx.stroke();

      // Subtle scattered ground grime patches so terrain feels worn & dead
      ctx.fillStyle = 'rgba(18, 16, 20, 0.14)';
      const grimeX = Math.max(z.x + 120, Math.floor(left / 320) * 320);
      const grimeY = Math.max(z.y + 120, Math.floor(top / 320) * 320);
      for (let px = grimeX; px < Math.min(z.x + z.width - 60, right); px += 320) {
        for (let py = grimeY; py < Math.min(z.y + z.height - 60, bottom); py += 320) {
          const h = ((px * 73856093) ^ (py * 19349663)) >>> 0;
          if ((h & 3) === 0) {
            ctx.beginPath();
            ctx.ellipse(px + (h % 90) - 45, py + ((h >> 5) % 90) - 45, 34 + (h % 28), 18 + (h % 16), (h % 6) * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (z.cleared) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.2)';
        ctx.lineWidth = 6;
        ctx.setLineDash([18, 14]);
        ctx.strokeRect(z.x + 16, z.y + 16, z.width - 32, z.height - 32);
        ctx.restore();
      }
    }

    // 2. Cracked Dark Charcoal Asphalt Roads & Weathered Concrete Sidewalks
    for (const r of state.roads) {
      if (r.x + r.w < left || r.x > right || r.y + r.h < top || r.y > bottom) continue;
      ctx.fillStyle = '#575B61';
      this.setCartoonStroke(ctx, 3);
      ctx.fillRect(r.x - 16, r.y - 16, r.w + 32, r.h + 32);
      ctx.strokeRect(r.x - 16, r.y - 16, r.w + 32, r.h + 32);

      ctx.fillStyle = '#2A2E35';
      ctx.fillRect(r.x, r.y, r.w, r.h);

      // Deterministic weathered asphalt cracks & dark oil/rain stains
      ctx.save();
      ctx.strokeStyle = 'rgba(12, 14, 18, 0.52)';
      ctx.lineWidth = 1.8;
      if (r.orientation === 'h') {
        const startC = Math.max(r.x + 60, Math.floor(left / 260) * 260);
        const endC = Math.min(r.x + r.w - 60, right);
        for (let cx = startC; cx <= endC; cx += 260) {
          const ch = ((cx * 2654435761) ^ (r.y * 40503)) >>> 0;
          const cy = r.y + 18 + (ch % Math.max(12, r.h - 36));
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + 16, cy + ((ch & 1) ? 9 : -9));
          ctx.lineTo(cx + 31, cy + ((ch & 2) ? 4 : -6));
          ctx.stroke();
          if ((ch & 3) === 1) {
            ctx.fillStyle = 'rgba(12, 14, 20, 0.36)';
            ctx.beginPath();
            ctx.ellipse(cx + 90, r.y + r.h * 0.32 + ((ch >> 4) % 24), 22, 10, 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        const startC = Math.max(r.y + 60, Math.floor(top / 260) * 260);
        const endC = Math.min(r.y + r.h - 60, bottom);
        for (let cy = startC; cy <= endC; cy += 260) {
          const ch = ((cy * 2654435761) ^ (r.x * 40503)) >>> 0;
          const cx = r.x + 18 + (ch % Math.max(12, r.w - 36));
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + ((ch & 1) ? 9 : -9), cy + 16);
          ctx.lineTo(cx + ((ch & 2) ? 4 : -6), cy + 31);
          ctx.stroke();
          if ((ch & 3) === 2) {
            ctx.fillStyle = 'rgba(12, 14, 20, 0.36)';
            ctx.beginPath();
            ctx.ellipse(r.x + r.w * 0.36 + ((ch >> 4) % 24), cy + 88, 11, 22, -0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Faded dirty yellow lane dashes
      ctx.strokeStyle = '#8C7232';
      ctx.lineWidth = 4;
      ctx.setLineDash([28, 24]);
      ctx.beginPath();
      if (r.orientation === 'h') {
        ctx.moveTo(Math.max(r.x, left), r.y + r.h * 0.5);
        ctx.lineTo(Math.min(r.x + r.w, right), r.y + r.h * 0.5);
      } else {
        ctx.moveTo(r.x + r.w * 0.5, Math.max(r.y, top));
        ctx.lineTo(r.x + r.w * 0.5, Math.min(r.y + r.h, bottom));
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2a. Weathered Grim Concrete Plazas (cracked paving tiles + dark curb border)
    for (const pl of state.plazas) {
      if (pl.x + pl.w < left || pl.x > right || pl.y + pl.h < top || pl.y > bottom) continue;
      ctx.save();
      this.setCartoonStroke(ctx, 3);
      ctx.fillStyle = '#6B7078';
      this.roundRect(ctx, pl.x, pl.y, pl.w, pl.h, 12);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(15, 18, 24, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let tx = pl.x + 42; tx < pl.x + pl.w; tx += 42) {
        ctx.moveTo(tx, pl.y + 4);
        ctx.lineTo(tx, pl.y + pl.h - 4);
      }
      for (let ty = pl.y + 42; ty < pl.y + pl.h; ty += 42) {
        ctx.moveTo(pl.x + 4, ty);
        ctx.lineTo(pl.x + pl.w - 4, ty);
      }
      ctx.stroke();
      // Central cracked stone planter/fountain base
      ctx.fillStyle = '#494E57';
      this.setCartoonStroke(ctx, 3);
      ctx.beginPath();
      ctx.arc(pl.x + pl.w * 0.5, pl.y + pl.h * 0.5, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#252930';
      ctx.beginPath();
      ctx.arc(pl.x + pl.w * 0.5, pl.y + pl.h * 0.5, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2b. Rivers & Lakes + Foam + Bridges & Fords
    this.drawWaterAndBridges(ctx, state.waterBodies, state.bridges, left, right, top, bottom, state.elapsed);

    // 2c. Ground-level flora (tall grass, flowers, fallen logs, pebbles, reeds)
    for (const fl of state.flora) {
      if (fl.kind === 'dense_bush') continue;
      if (fl.x + 40 < left || fl.x - 40 > right || fl.y + 40 < top || fl.y - 40 > bottom) continue;
      this.drawFlora(ctx, fl, state.elapsed, false);
    }

    // 2d. Abandoned Campsites
    for (const c of state.campsites) {
      if (c.x + 220 < left || c.x - 220 > right || c.y + 220 < top || c.y - 220 > bottom) continue;
      this.drawCampsite(ctx, c, state.elapsed);
    }

    // 3. Building Floors & Interiors
    const visibleBuildings: Building[] = [];
    for (const b of state.buildings) {
      if (b.x + b.w < left || b.x > right || b.y + b.h < top || b.y > bottom) continue;
      visibleBuildings.push(b);
      this.drawBuildingInterior(ctx, b, state.elapsed);
    }

    // 4. World Obstacles (ground hazards, gates, crates, dig spots, traps, fire patches)
    for (const obs of state.obstacles) {
      if (obs.resolved && obs.kind !== 'generator') continue;
      if (obs.x + obs.w < left || obs.x > right || obs.y + obs.h < top || obs.y > bottom) continue;
      this.drawWorldObstacle(ctx, obs, state.elapsed);
    }

    // 5. Player-built structures
    for (const s of state.structures) {
      if (s.x + s.w < left || s.x > right || s.y + s.h < top || s.y > bottom) continue;
      if (s.kind !== 'roof') {
        this.drawPlayerStructure(ctx, s, state.elapsed);
      }
    }

    // 6. Ground Loot
    for (const loot of state.groundLoot) {
      if (loot.x < left || loot.x > right || loot.y < top || loot.y > bottom) continue;
      this.drawGroundLoot(ctx, loot, state.elapsed);
    }

    // 7. Environment Props (trees, 6 vehicles, crates, streetlights)
    for (const prop of state.props) {
      if (prop.depleted) continue;
      if (prop.x + 70 < left || prop.x - 70 > right || prop.y + 70 < top || prop.y - 70 > bottom) continue;
      this.drawWorldProp(ctx, prop, state.elapsed);
    }

    // 8. Survivors
    for (const surv of state.survivors) {
      if (surv.x < left || surv.x > right || surv.y < top || surv.y > bottom) continue;
      this.drawSurvivor(ctx, surv);
    }

    // 9. Zombies
    for (const z of state.zombies) {
      if (z.x < left || z.x > right || z.y < top || z.y > bottom) continue;
      this.drawZombie(ctx, z);
    }

    // 10. Player
    if (state.showPlayer) {
      this.drawPlayer(ctx, state.player);
    }

    // 10b. Stealth Dense Bushes (drawn above actors with soft translucency when player hides inside)
    for (const fl of state.flora) {
      if (fl.kind !== 'dense_bush') continue;
      if (fl.x + 48 < left || fl.x - 48 > right || fl.y + 48 < top || fl.y - 48 > bottom) continue;
      const hiding = state.showPlayer && Math.hypot(fl.x - state.player.x, fl.y - state.player.y) <= fl.radius + 14;
      this.drawFlora(ctx, fl, state.elapsed, hiding);
    }

    // 11. Sound Waves (differentiated by noise type)
    for (const sw of state.soundWaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      const isAlarm = sw.type === 'alarm';
      const isPhone = sw.type === 'phone';
      const isGun = sw.type === 'gun' || sw.type === 'rifle';
      const isDoor = sw.type === 'door_bash' || sw.type === 'door_break';
      const isStealth = sw.type === 'stealth' || sw.type === 'glass';

      ctx.save();
      const baseColor =
        sw.color ??
        (isAlarm ? '#EF4444' : isPhone ? '#38BDF8' : isGun ? '#F87171' : isDoor ? '#F59E0B' : isStealth ? '#CBD5E1' : '#FBBF24');

      ctx.globalAlpha = alpha * (isStealth ? 0.42 : isAlarm ? 0.92 : 0.85);
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = isAlarm ? 5.5 : isPhone ? 4.5 : isStealth ? 2 : 3.8;
      if (isPhone || isStealth) {
        ctx.setLineDash(isPhone ? [16, 10] : [8, 8]);
      }
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();

      if (!isStealth) {
        ctx.setLineDash([]);
        ctx.globalAlpha = alpha * (isAlarm ? 0.68 : 0.52);
        ctx.strokeStyle = isAlarm ? '#FCA5A5' : isPhone ? '#BAE6FD' : isGun ? '#FDE047' : '#FED7AA';
        ctx.lineWidth = isAlarm ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, Math.max(8, sw.radius * (isAlarm ? 0.76 : 0.65)), 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isAlarm || isPhone) {
        ctx.globalAlpha = alpha * 0.42;
        ctx.strokeStyle = isAlarm ? '#FEF2F2' : '#E0F2FE';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, Math.max(6, sw.radius * 0.45), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 12. Projectiles
    for (const p of state.projectiles) {
      if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;
      this.drawProjectile(ctx, p);
    }

    // 13. Building Roofs & Player Roofs
    for (const b of visibleBuildings) {
      if (b.roofAlpha > 0.04) {
        this.drawBuildingRoof(ctx, b);
      }
    }
    for (const s of state.structures) {
      if (s.kind === 'roof' && s.x + s.w >= left && s.x <= right && s.y + s.h >= top && s.y <= bottom) {
        this.drawPlayerStructure(ctx, s, state.elapsed);
      }
    }

    // 14. Build placement ghost preview
    if (state.buildPreview.active) {
      this.drawBuildPreview(ctx, state.buildPreview);
    }

    // 15. Pooled Particles
    for (const pt of state.particles) {
      if (!pt.active) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      if (pt.outline) {
        this.setCartoonStroke(ctx, 2.2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 16. Floating combat / loot texts
    for (const ft of state.floatingTexts) {
      if (!ft.active) continue;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = INK;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 17. Context interaction prompt
    if (state.interactPrompt) {
      const { text, x, y } = state.interactPrompt;
      ctx.save();
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(text).width + 24;
      const bx = x - tw * 0.5;
      const by = y - 48;
      ctx.fillStyle = '#FEF3C7';
      this.setCartoonStroke(ctx, 3);
      this.roundRect(ctx, bx, by, tw, 28, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, by + 14);
      ctx.restore();
    }

    ctx.restore();

    // 18. Horror Title Background (drifting fog, ash, flickering beam, lightning zombie silhouettes)
    if (!state.showPlayer) {
      this.renderHorrorTitleAtmosphere(ctx, width, height, state.elapsed);
      return;
    }

    // 19. True Night Darkness Layer (ZERO automatic player light aura!)
    this.renderDayNightLighting(ctx, width, height, camX, camY, state);
  }

  private renderHorrorTitleAtmosphere(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    elapsed: number
  ): void {
    // Near-total pitch darkness veil
    ctx.save();
    ctx.fillStyle = '#030306';
    ctx.fillRect(0, 0, width, height);

    // Occasional distant lightning flash (double-bolt strobe)
    const cycle = elapsed % 8.4;
    const flash =
      (cycle > 6.45 && cycle < 6.58) || (cycle > 6.7 && cycle < 6.82)
        ? 0.58
        : cycle > 6.82 && cycle < 7.25
          ? (1 - (cycle - 6.82) / 0.43) * 0.22
          : 0;
    if (flash > 0) {
      const lGrad = ctx.createLinearGradient(0, 0, 0, height * 0.85);
      lGrad.addColorStop(0, `rgba(186, 210, 238, ${(flash * 0.72).toFixed(3)})`);
      lGrad.addColorStop(1, `rgba(65, 22, 30, ${(flash * 0.38).toFixed(3)})`);
      ctx.fillStyle = lGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Distant ruined city skyline + broken windows + water tower (only visible on lightning or dying flashlight)
    const horizonY = height * 0.72;
    const skylineBuildings = [
      { x: -0.02, w: 0.11, h: 0.32, broken: true },
      { x: 0.08, w: 0.09, h: 0.44, broken: false },
      { x: 0.17, w: 0.12, h: 0.27, broken: true },
      { x: 0.30, w: 0.08, h: 0.38, broken: false },
      { x: 0.62, w: 0.09, h: 0.42, broken: true },
      { x: 0.71, w: 0.13, h: 0.31, broken: false },
      { x: 0.83, w: 0.10, h: 0.46, broken: true },
      { x: 0.92, w: 0.11, h: 0.29, broken: false },
    ];
    ctx.fillStyle = flash > 0.2 ? '#0B0D14' : '#05060A';
    for (let i = 0; i < skylineBuildings.length; i++) {
      const b = skylineBuildings[i];
      const bx = b.x * width;
      const bw = b.w * width;
      const bh = b.h * height;
      const by = horizonY - bh;
      ctx.beginPath();
      ctx.moveTo(bx, horizonY + 12);
      ctx.lineTo(bx, by + (b.broken ? 22 : 0));
      if (b.broken) {
        ctx.lineTo(bx + bw * 0.32, by + 6);
        ctx.lineTo(bx + bw * 0.56, by + 30);
        ctx.lineTo(bx + bw * 0.82, by + 10);
      } else {
        ctx.lineTo(bx + bw, by);
      }
      ctx.lineTo(bx + bw, horizonY + 12);
      ctx.closePath();
      ctx.fill();

      // Faint broken window slits on lightning
      if (flash > 0.18) {
        ctx.fillStyle = `rgba(148, 163, 184, ${(flash * 0.35).toFixed(3)})`;
        for (let wy = by + 38; wy < horizonY - 24; wy += 32) {
          for (let wx = bx + 14; wx < bx + bw - 20; wx += 28) {
            if (((Math.floor(wx) + Math.floor(wy)) % 5) !== 0) {
              ctx.fillRect(wx, wy, 10, 14);
            }
          }
        }
        ctx.fillStyle = '#0B0D14';
      }
    }

    // Ground & crooked dead trees / utility poles
    ctx.fillStyle = flash > 0.22 ? '#08090E' : '#040407';
    ctx.fillRect(0, horizonY, width, height - horizonY);
    for (let i = 0; i < 10; i++) {
      const tx = ((i * width) / 9 + 30) % (width + 60) - 30;
      const th = 120 + ((i * 61) % 130);
      ctx.fillRect(tx - 6, horizonY + 8 - th, 12, th + 20);
      ctx.strokeStyle = flash > 0.22 ? '#0B0D14' : '#050509';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx, horizonY - th * 0.65);
      ctx.lineTo(tx - 30 - (i % 3) * 8, horizonY - th * 0.85);
      ctx.moveTo(tx, horizonY - th * 0.72);
      ctx.lineTo(tx + 28 + (i % 2) * 10, horizonY - th * 0.92);
      ctx.stroke();
    }

    // Dying sputtering flashlight beam cutting weakly across the fog
    const sweepAngle = Math.sin(elapsed * 0.33) * 0.56 + Math.sin(elapsed * 0.9) * 0.08;
    const sputterHash = Math.sin(elapsed * 37) * Math.sin(elapsed * 19);
    const beamPower = sputterHash > 0.82 ? 0.03 : sputterHash > 0.55 ? 0.14 : 0.28;
    const bx = width * 0.5;
    const by = height * 0.98;
    const beamLen = Math.max(width, height) * 0.86;
    const beamAngle = -Math.PI * 0.5 + sweepAngle;

    ctx.globalAlpha = beamPower;
    const beamGrad = ctx.createRadialGradient(bx, by, 18, bx, by, beamLen);
    beamGrad.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
    beamGrad.addColorStop(0.45, 'rgba(180, 192, 204, 0.26)');
    beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.arc(bx, by, beamLen, beamAngle - 0.17, beamAngle + 0.17);
    ctx.closePath();
    ctx.fill();

    // Zombie silhouettes + eerie tiny glowing eyes revealed briefly in lightning or flashlight beam
    const zCount = 8;
    for (let i = 0; i < zCount; i++) {
      const sway = Math.sin(elapsed * (0.4 + (i % 3) * 0.15) + i * 2.1) * 10;
      const zx = width * (0.09 + i * 0.118) + sway;
      const zy = horizonY + 8 + (i % 3) * 18;
      const angleToZ = Math.atan2(zy - by, zx - bx);
      const inBeam = Math.abs(angleToZ - beamAngle) < 0.2 && beamPower > 0.1;
      const reveal = flash > 0.18 ? 0.92 : inBeam ? 0.72 : 0.12;

      ctx.globalAlpha = reveal;
      ctx.fillStyle = '#040508';
      const sc = 0.85 + (i % 3) * 0.18;
      ctx.beginPath();
      ctx.arc(zx, zy - 30 * sc, 12 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(zx - 11 * sc, zy - 18 * sc, 22 * sc, 46 * sc);
      ctx.fillRect(zx - 18 * sc, zy - 12 * sc, 7 * sc, 24 * sc);
      ctx.fillRect(zx + 11 * sc, zy - 14 * sc, 7 * sc, 25 * sc);

      // Faint staring glowing eyes in the dark
      const eyeAlpha = flash > 0.2 ? 0.95 : inBeam ? 0.82 : 0.22 + Math.max(0, Math.sin(elapsed * 0.9 + i * 1.7)) * 0.18;
      ctx.globalAlpha = eyeAlpha;
      ctx.fillStyle = i % 3 === 0 ? '#DC2626' : '#E2E8F0';
      ctx.beginPath();
      ctx.arc(zx - 4 * sc, zy - 31 * sc, 1.8 * sc, 0, Math.PI * 2);
      ctx.arc(zx + 4 * sc, zy - 31 * sc, 1.8 * sc, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thick multi-layer drifting fog banks
    ctx.globalAlpha = 1;
    for (let f = 0; f < 7; f++) {
      const fx = ((elapsed * (16 + f * 6) + f * 290) % (width + 640)) - 320;
      const fy = height * (0.56 + (f % 4) * 0.1);
      const rad = 240 + (f % 3) * 60;
      const rg = ctx.createRadialGradient(fx, fy, 16, fx, fy, rad);
      rg.addColorStop(0, f % 2 === 0 ? 'rgba(100, 116, 139, 0.17)' : 'rgba(68, 42, 48, 0.11)');
      rg.addColorStop(1, 'rgba(5, 6, 10, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(fx, fy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating ash & cinder dust particles
    for (let a = 0; a < 58; a++) {
      const px = ((a * 173 + elapsed * (14 + (a % 5) * 4)) % (width + 40)) - 20;
      const py = ((a * 97 - elapsed * (12 + (a % 4) * 5)) % (height + 40) + height + 40) % (height + 40) - 20;
      ctx.fillStyle = a % 9 === 0 ? 'rgba(220, 38, 38, 0.55)' : 'rgba(226, 232, 240, 0.36)';
      ctx.beginPath();
      ctx.arc(px, py, 1.1 + (a % 3) * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle old film grain / horizontal VHS static interference lines
    const grainSeed = Math.floor(elapsed * 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let g = 0; g < 18; g++) {
      const gy = ((grainSeed * 97 + g * 53) % Math.max(1, height));
      const gw = 120 + ((grainSeed * 31 + g * 89) % Math.max(80, width * 0.7));
      const gx = ((grainSeed * 43 + g * 127) % Math.max(1, width));
      ctx.fillRect(gx - gw * 0.3, gy, gw, 1.5);
    }

    // Tight closed pitch-black vignette
    const vig = ctx.createRadialGradient(width * 0.5, height * 0.44, width * 0.1, width * 0.5, height * 0.5, width * 0.64);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.65, 'rgba(4, 2, 6, 0.55)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.96)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  private drawWaterAndBridges(
    ctx: CanvasRenderingContext2D,
    waterBodies: WaterBody[],
    bridges: Bridge[],
    left: number,
    right: number,
    top: number,
    bottom: number,
    elapsed: number
  ): void {
    ctx.save();
    for (const wb of waterBodies) {
      if (wb.kind === 'lake' && wb.cx !== undefined && wb.cy !== undefined && wb.rx && wb.ry) {
        if (wb.cx + wb.rx < left || wb.cx - wb.rx > right || wb.cy + wb.ry < top || wb.cy - wb.ry > bottom) continue;
        ctx.save();
        ctx.translate(wb.cx, wb.cy);
        ctx.rotate(wb.angle ?? 0);
        // Muddy/sandy shore bank
        ctx.fillStyle = '#927B58';
        ctx.beginPath();
        ctx.ellipse(0, 0, wb.rx + 20, wb.ry + 20, 0, 0, Math.PI * 2);
        ctx.fill();
        this.setCartoonStroke(ctx, 3);
        ctx.stroke();
        // Shallow water ring
        ctx.fillStyle = '#3B7A8C';
        ctx.beginPath();
        ctx.ellipse(0, 0, wb.rx, wb.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Deep center
        ctx.fillStyle = '#1E4658';
        ctx.beginPath();
        ctx.ellipse(0, 0, wb.rx * 0.8, wb.ry * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Subtle animated foam ripples
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        const wave = Math.sin(elapsed * 2.2) * 5;
        ctx.ellipse(0, 0, wb.rx * 0.56 + wave, wb.ry * 0.56 - wave * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (wb.kind === 'river' && wb.points && wb.width) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const trace = () => {
          ctx.beginPath();
          ctx.moveTo(wb.points![0].x, wb.points![0].y);
          for (let i = 1; i < wb.points!.length; i++) {
            ctx.lineTo(wb.points![i].x, wb.points![i].y);
          }
        };
        trace();
        ctx.strokeStyle = INK;
        ctx.lineWidth = wb.width + 44;
        ctx.stroke();
        trace();
        ctx.strokeStyle = '#927B58';
        ctx.lineWidth = wb.width + 36;
        ctx.stroke();
        trace();
        ctx.strokeStyle = '#3B7A8C';
        ctx.lineWidth = wb.width;
        ctx.stroke();
        trace();
        ctx.strokeStyle = '#1E4658';
        ctx.lineWidth = wb.width * 0.66;
        ctx.stroke();
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.32)';
        ctx.lineWidth = 4;
        ctx.setLineDash([28, 36]);
        ctx.lineDashOffset = -elapsed * 28;
        trace();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Bridges & Shallow Fords
    for (const br of bridges) {
      if (br.x + br.w < left || br.x > right || br.y + br.h < top || br.y > bottom) continue;
      if (br.kind === 'ford') {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
        this.roundRect(ctx, br.x, br.y, br.w, br.h, 14);
        ctx.fill();
        ctx.fillStyle = '#94A3B8';
        for (let sx = br.x + 18; sx < br.x + br.w - 14; sx += 28) {
          for (let sy = br.y + 18; sy < br.y + br.h - 14; sy += 28) {
            ctx.beginPath();
            ctx.ellipse(sx, sy, 9, 6, 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        this.setCartoonStroke(ctx, 3.2);
        ctx.fillStyle = br.kind === 'concrete' ? '#64748B' : '#92400E';
        this.roundRect(ctx, br.x, br.y, br.w, br.h, 6);
        ctx.fill();
        ctx.stroke();
        // Deck planks or guard rails
        ctx.strokeStyle = br.kind === 'concrete' ? '#CBD5E1' : '#D97706';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (br.w > br.h) {
          for (let px = br.x + 16; px < br.x + br.w; px += 18) {
            ctx.moveTo(px, br.y + 4);
            ctx.lineTo(px, br.y + br.h - 4);
          }
        } else {
          for (let py = br.y + 16; py < br.y + br.h; py += 18) {
            ctx.moveTo(br.x + 4, py);
            ctx.lineTo(br.x + br.w - 4, py);
          }
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawFlora(ctx: CanvasRenderingContext2D, fl: DecorFlora, elapsed: number, stealthAlpha: boolean): void {
    ctx.save();
    if (stealthAlpha) ctx.globalAlpha = 0.45;
    switch (fl.kind) {
      case 'dense_bush': {
        this.setCartoonStroke(ctx, 2.8);
        ctx.fillStyle = '#2B5130';
        ctx.beginPath();
        ctx.arc(fl.x - 10, fl.y + 2, fl.radius * 0.65, 0, Math.PI * 2);
        ctx.arc(fl.x + 10, fl.y + 2, fl.radius * 0.65, 0, Math.PI * 2);
        ctx.arc(fl.x, fl.y - 8, fl.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4A7D43';
        ctx.beginPath();
        ctx.arc(fl.x - 4, fl.y - 8, fl.radius * 0.38, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'tall_grass': {
        const sway = Math.sin(elapsed * 2.4 + fl.x) * 3;
        ctx.strokeStyle = fl.color ?? '#658F4B';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = -2; i <= 2; i++) {
          ctx.moveTo(fl.x + i * 5, fl.y + 5);
          ctx.lineTo(fl.x + i * 6 + sway, fl.y - 9 - Math.abs(i) * 2);
        }
        ctx.stroke();
        break;
      }
      case 'fallen_log': {
        ctx.translate(fl.x, fl.y);
        ctx.rotate(fl.angle ?? 0);
        this.setCartoonStroke(ctx, 2.8);
        ctx.fillStyle = '#6B4423';
        this.roundRect(ctx, -26, -7, 52, 14, 6);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'dry_flower': {
        ctx.fillStyle = fl.color ?? '#D97706';
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, 4.5, 0, Math.PI * 2);
        ctx.arc(fl.x + 8, fl.y + 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'small_rock': {
        this.setCartoonStroke(ctx, 2.2);
        ctx.fillStyle = '#78716C';
        ctx.beginPath();
        ctx.ellipse(fl.x, fl.y, fl.radius, fl.radius * 0.72, fl.angle ?? 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'reeds': {
        const sway = Math.sin(elapsed * 2.0 + fl.y) * 2.5;
        ctx.strokeStyle = '#6F7D43';
        ctx.lineWidth = 2.6;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(fl.x + i * 6, fl.y + 8);
          ctx.lineTo(fl.x + i * 6 + sway, fl.y - 12);
          ctx.stroke();
          ctx.fillStyle = '#78350F';
          ctx.fillRect(fl.x + i * 6 + sway - 2, fl.y - 14, 4, 7);
        }
        break;
      }
    }
    ctx.restore();
  }

  private drawCampsite(ctx: CanvasRenderingContext2D, c: Campsite, elapsed: number): void {
    ctx.save();
    // Dirt clearing patch
    ctx.fillStyle = 'rgba(107, 84, 58, 0.48)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 128, 102, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone fire ring & logs
    this.setCartoonStroke(ctx, 2.6);
    ctx.fillStyle = '#6B4423';
    this.roundRect(ctx, c.fireX - 48, c.fireY + 26, 36, 12, 4);
    ctx.fill();
    ctx.stroke();
    this.roundRect(ctx, c.fireX + 16, c.fireY + 26, 36, 12, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(c.fireX, c.fireY, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.arc(c.fireX, c.fireY, 12, 0, Math.PI * 2);
    ctx.fill();
    if (c.fireLit) {
      const flick = Math.sin(elapsed * 12 + c.x) * 3;
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(c.fireX, c.fireY, 11 + flick * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(c.fireX, c.fireY - 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Supply crate
    if (!c.crateLooted) {
      ctx.fillStyle = '#B45309';
      this.roundRect(ctx, c.crateX - 14, c.crateY - 14, 28, 28, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(c.crateX + 10, c.crateY - 10, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Canvas Tents
    for (const t of c.tents) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      ctx.globalAlpha = t.looted ? 0.68 : 1;
      ctx.fillStyle = t.torn ? '#64748B' : t.color;
      this.roundRect(ctx, -28, -20, 56, 40, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(28, 0);
      ctx.stroke();
      if (t.torn) {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(-10, -8, 16, 10);
      }
      if (!t.looted) {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(20, -12, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private renderDayNightLighting(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camX: number,
    camY: number,
    state: RenderContextState
  ): void {
    const sunAngle = (state.timeOfDay - 0.25) * Math.PI * 2;
    const daylight = Math.sin(sunAngle);
    // Claustrophobic overcast ash-grey daylight (never cheerful/sunny!) ramping to abyssal night
    const baseDark = Math.max(0.26, Math.min(0.91, (-daylight + 0.45) * 0.68));

    const playerInside = state.buildings.some(
      (b) =>
        state.player.x > b.x + 8 &&
        state.player.x < b.x + b.w - 8 &&
        state.player.y > b.y + 8 &&
        state.player.y < b.y + b.h - 8
    );

    // Calculate nearest stalking/chasing zombie for dread effects
    let minZombieDist = Infinity;
    let chasingNear = false;
    for (const z of state.zombies) {
      if (z.state === 'ko') continue;
      const d = Math.hypot(z.x - state.player.x, z.y - state.player.y);
      if (d < minZombieDist) minZombieDist = d;
      if ((z.state === 'chase' || z.state === 'bashing' || z.state === 'windup') && d < 360) {
        chasingNear = true;
      }
    }

    const proximityFear = Math.max(0, Math.min(1, (380 - minZombieDist) / 340));
    const stressFear = Math.max(0, Math.min(1, state.player.stress / 100));
    const hpFear = Math.max(0, Math.min(1, (48 - state.player.hp) / 48));
    const fearLevel = Math.min(
      1,
      Math.max(proximityFear * (chasingNear ? 1.0 : 0.65), stressFear * 0.85, hpFear * 0.9, state.player.bleeding ? 0.55 : 0)
    );

    // Sparse ominous lightning flash at night (briefly reveals horrors & cast shadows in the street)
    const lCycle = state.elapsed % 31.5;
    const lightning =
      baseDark > 0.5 && ((lCycle > 24.0 && lCycle < 24.13) || (lCycle > 24.22 && lCycle < 24.34))
        ? 0.62
        : baseDark > 0.5 && lCycle > 24.34 && lCycle < 24.75
          ? (1 - (lCycle - 24.34) / 0.41) * 0.2
          : 0;
    const darkness = Math.max(0.18, baseDark + (playerInside ? 0.14 : 0) - lightning * 0.52);

    const vLeft = camX - width * 0.5 - 320;
    const vRight = camX + width * 0.5 + 320;
    const vTop = camY - height * 0.5 - 320;
    const vBottom = camY + height * 0.5 + 320;
    const toScreenX = (wx: number) => wx - camX + width * 0.5;
    const toScreenY = (wy: number) => wy - camY + height * 0.5;

    // Gather solid shadow-casting segments (walls, closed doors) & circles (cars, trees, crates, dumpsters) near viewport
    const shadowRects: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (const b of state.buildings) {
      if (b.x + b.w < vLeft || b.x > vRight || b.y + b.h < vTop || b.y > vBottom) continue;
      for (const w of b.walls) shadowRects.push(w);
      for (const d of b.doors) {
        if (!d.open && !d.broken) shadowRects.push(d);
      }
    }
    const rayIntersectAABB = (
      ox: number,
      oy: number,
      dx: number,
      dy: number,
      maxDist: number,
      r: { x: number; y: number; w: number; h: number }
    ): number => {
      const invX = dx !== 0 ? 1 / dx : 1e9;
      const invY = dy !== 0 ? 1 / dy : 1e9;
      const t1 = (r.x - ox) * invX;
      const t2 = (r.x + r.w - ox) * invX;
      const t3 = (r.y - oy) * invY;
      const t4 = (r.y + r.h - oy) * invY;
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
      if (tmax < 0 || tmin > tmax || tmin > maxDist) return maxDist;
      return tmin >= 0 ? tmin : maxDist;
    };

    const rayIntersectCircle = (
      ox: number,
      oy: number,
      dx: number,
      dy: number,
      maxDist: number,
      cx: number,
      cy: number,
      cr: number
    ): number => {
      const fx = ox - cx;
      const fy = oy - cy;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - cr * cr;
      let disc = b * b - 4 * c;
      if (disc < 0) return maxDist;
      disc = Math.sqrt(disc);
      const t1 = (-b - disc) * 0.5;
      if (t1 >= 6 && t1 < maxDist) return t1;
      return maxDist;
    };

    // Fast raycast flashlight visibility polygon in world coordinates
    const buildShadowedCone = (wx: number, wy: number, angle: number, range: number, spread: number) => {
      const nearbyCircles: Array<{ x: number; y: number; r: number }> = [];
      for (const p of state.props) {
        if (p.depleted || p.kind === 'streetlight' || p.kind === 'bench') continue;
        if (Math.hypot(p.x - wx, p.y - wy) > range + p.radius) continue;
        const occR = p.kind === 'tree' || p.kind === 'pine' ? p.radius * 0.52 : p.radius * 0.85;
        nearbyCircles.push({ x: p.x, y: p.y, r: occR });
      }
      const rayCount = 58;
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= rayCount; i++) {
        const a = angle - spread + (i / rayCount) * spread * 2;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        let best = range;
        for (let ri = 0; ri < shadowRects.length; ri++) {
          const t = rayIntersectAABB(wx, wy, dx, dy, best, shadowRects[ri]);
          if (t < best) best = t;
        }
        for (let ci = 0; ci < nearbyCircles.length; ci++) {
          const c = nearbyCircles[ci];
          const t = rayIntersectCircle(wx, wy, dx, dy, best, c.x, c.y, c.r);
          if (t < best) best = t;
        }
        pts.push({ x: toScreenX(wx + dx * best), y: toScreenY(wy + dy * best) });
      }
      return pts;
    };

    // Elongated ambient obstacle shadows cast onto the ground (trees, vehicles, dumpsters) for depth
    ctx.save();
    const shDx = 16 + (1 - Math.max(0, daylight)) * 18;
    const shDy = 12 + (1 - Math.max(0, daylight)) * 14;
    ctx.fillStyle = `rgba(6, 5, 10, ${(0.22 + darkness * 0.22).toFixed(3)})`;
    for (const p of state.props) {
      if (p.depleted || p.kind === 'bench') continue;
      if (p.x < vLeft || p.x > vRight || p.y < vTop || p.y > vBottom) continue;
      const sx = toScreenX(p.x + shDx * 0.7);
      const sy = toScreenY(p.y + shDy * 0.7);
      const rx = p.kind === 'scrap_car' ? p.radius * 1.15 : p.kind === 'tree' || p.kind === 'pine' ? p.radius * 1.35 : p.radius * 0.9;
      const ry = p.radius * 0.65;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (darkness > 0.03) {
      if (this.lightCanvas.width !== width || this.lightCanvas.height !== height) {
        this.lightCanvas.width = width;
        this.lightCanvas.height = height;
      }

      const lctx = this.lightCtx;
      lctx.clearRect(0, 0, width, height);
      lctx.globalCompositeOperation = 'source-over';
      // Oppressive cold abyssal slate-black wash (ash overcast in day, near-black at night)
      lctx.fillStyle = `rgba(6, 6, 10, ${darkness.toFixed(3)})`;
      lctx.fillRect(0, 0, width, height);

      const punchHole = (wx: number, wy: number, radius: number, flicker = 0) => {
        const sx = toScreenX(wx);
        const sy = toScreenY(wy);
        if (sx < -radius || sx > width + radius || sy < -radius || sy > height + radius) return;
        const r = Math.max(12, radius + flicker);
        const g = lctx.createRadialGradient(sx, sy, r * 0.08, sx, sy, r);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.52, 'rgba(0,0,0,0.62)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(sx, sy, r, 0, Math.PI * 2);
        lctx.fill();
      };

      let lastConePts: Array<{ x: number; y: number }> | null = null;
      let lastConeMeta: { sx: number; sy: number; range: number } | null = null;

      const punchFlashlightCone = (wx: number, wy: number, angle: number, range: number, spread: number) => {
        const sx = toScreenX(wx);
        const sy = toScreenY(wy);
        const pts = buildShadowedCone(wx, wy, angle, range, spread);
        lastConePts = pts;
        lastConeMeta = { sx, sy, range };

        // Wide soft outer penumbra (raycast-clipped by walls, doors & obstacles!)
        const outerG = lctx.createRadialGradient(sx, sy, 10, sx, sy, range);
        outerG.addColorStop(0, 'rgba(0,0,0,0.96)');
        outerG.addColorStop(0.45, 'rgba(0,0,0,0.82)');
        outerG.addColorStop(0.82, 'rgba(0,0,0,0.34)');
        outerG.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = outerG;
        lctx.beginPath();
        lctx.moveTo(sx, sy);
        for (let i = 0; i < pts.length; i++) lctx.lineTo(pts[i].x, pts[i].y);
        lctx.closePath();
        lctx.fill();

        // Tighter bright central beam core for realistic halogen hotspot
        const corePts = buildShadowedCone(wx, wy, angle, range * 0.94, spread * 0.48);
        const coreG = lctx.createRadialGradient(sx, sy, 6, sx, sy, range * 0.92);
        coreG.addColorStop(0, 'rgba(0,0,0,1)');
        coreG.addColorStop(0.7, 'rgba(0,0,0,0.95)');
        coreG.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = coreG;
        lctx.beginPath();
        lctx.moveTo(sx, sy);
        for (let i = 0; i < corePts.length; i++) lctx.lineTo(corePts[i].x, corePts[i].y);
        lctx.closePath();
        lctx.fill();

        // Subtle close ambient bounce right around the held lens
        punchHole(wx + Math.cos(angle) * 18, wy + Math.sin(angle) * 18, 48, 0);
      };

      const drawWarmTint = (wx: number, wy: number, radius: number, color: string) => {
        const sx = toScreenX(wx);
        const sy = toScreenY(wy);
        if (sx < -radius || sx > width + radius || sy < -radius || sy > height + radius) return;
        const g = ctx.createRadialGradient(sx, sy, radius * 0.05, sx, sy, radius);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      };

      lctx.globalCompositeOperation = 'destination-out';
      const flicker = Math.sin(state.elapsed * 9) * 8;

      // Dread flashlight sputter when battery low OR a horror is lurking right near you
      const heldSlot = state.player.hotbar[state.player.selectedHotbar];
      const lowBatFlicker = state.player.flashlightBattery < 25 && Math.sin(state.elapsed * 29) * Math.sin(state.elapsed * 13) > 0.55;
      const dreadFlicker = minZombieDist < 210 && Math.sin(state.elapsed * 41) > 0.88;
      const beamActive = !lowBatFlicker && !dreadFlicker;

      const hasFlashlight =
        state.showPlayer && heldSlot?.itemId === 'flashlight' && state.player.flashlightOn && state.player.flashlightBattery > 0;
      const hasFlame = state.showPlayer && state.player.lighterLitTimer > 0;

      if (hasFlashlight && beamActive) {
        const modeIdx = state.player.toolModeIdx;
        const coneRange = state.strobeActive ? 450 : modeIdx === 4 ? 360 : 395;
        const coneSpread = state.strobeActive ? 0.68 : 0.42;
        punchFlashlightCone(state.player.x, state.player.y, state.player.angle, coneRange, coneSpread);
      } else if (state.strobeActive && state.showPlayer) {
        punchFlashlightCone(state.player.x, state.player.y, state.player.angle, 410, 0.66);
      } else if (hasFlame) {
        punchHole(state.player.x, state.player.y, 108, flicker * 0.7);
      }

      // Apply subtle cold halogen beam scatter on screen over the darkness mask
      const renderBeamScatter = () => {
        if (!lastConePts || !lastConeMeta) return;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const { sx, sy, range } = lastConeMeta;
        const bg = ctx.createRadialGradient(sx, sy, 8, sx, sy, range);
        bg.addColorStop(0, 'rgba(224, 232, 240, 0.22)');
        bg.addColorStop(0.55, 'rgba(180, 196, 210, 0.09)');
        bg.addColorStop(1, 'rgba(160, 180, 196, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        for (let i = 0; i < lastConePts.length; i++) ctx.lineTo(lastConePts[i].x, lastConePts[i].y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      // Stash scatter draw callback by running after lightCanvas blit below
      (this as unknown as { _renderBeamScatter?: () => void })._renderBeamScatter = renderBeamScatter;
      const vRight = camX + width * 0.5 + 300;
      const vTop = camY - height * 0.5 - 300;
      const vBottom = camY + height * 0.5 + 300;

      for (const p of state.props) {
        if (p.kind !== 'streetlight') continue;
        if (p.x < vLeft || p.x > vRight || p.y < vTop || p.y > vBottom) continue;
        // Occasional dead/dying streetlight flicker
        const lampHash = Math.sin(p.x * 0.013 + state.elapsed * 11.7);
        if (lampHash > 0.92) continue;
        punchHole(p.x, p.y, 165, Math.sin(state.elapsed * 6 + p.x) * 4);
      }
      for (const s of state.structures) {
        if ((s.kind !== 'campfire' && s.kind !== 'lantern') || s.lit === false) continue;
        if (s.x + s.w < vLeft || s.x > vRight || s.y + s.h < vTop || s.y > vBottom) continue;
        punchHole(s.x + s.w * 0.5, s.y + s.h * 0.5, s.kind === 'lantern' ? 275 : 235, s.kind === 'lantern' ? 0 : flicker);
      }
      for (const c of state.campsites) {
        if (!c.fireLit) continue;
        if (c.fireX < vLeft || c.fireX > vRight || c.fireY < vTop || c.fireY > vBottom) continue;
        punchHole(c.fireX, c.fireY, 225, flicker);
      }
      for (const o of state.obstacles) {
        if (o.x + o.w < vLeft || o.x > vRight || o.y + o.h < vTop || o.y > vBottom) continue;
        if (!o.resolved && o.kind === 'fire_patch') {
          punchHole(o.x + o.w * 0.5, o.y + o.h * 0.5, 200, flicker);
        } else if (o.kind === 'generator' && o.powered) {
          punchHole(o.x + o.w * 0.5, o.y + o.h * 0.5, 210, 0);
        }
      }
      for (const b of state.buildings) {
        if (b.x + b.w < vLeft || b.x > vRight || b.y + b.h < vTop || b.y > vBottom) continue;
        if (b.type === 'blacksmith') {
          const forge = b.furniture.find((f) => f.kind === 'forge');
          if (forge) {
            punchHole(forge.x + forge.w * 0.5, forge.y + forge.h * 0.5, 225, flicker);
          }
        }
        if (b.isStarterHouse) {
          const tv = b.furniture.find((f) => f.kind === 'tv');
          if (tv) {
            punchHole(tv.x + tv.w * 0.5, tv.y - 28, 168, flicker * 0.55);
          }
        }
        for (const win of b.windows) {
          punchHole(win.x + win.w * 0.5, win.y + win.h * 0.5, 62, 0);
        }
      }

      ctx.drawImage(this.lightCanvas, 0, 0);

      // Haunting faint staring eyes piercing through the pitch-black darkness!
      ctx.save();
      for (const z of state.zombies) {
        if (z.state === 'ko') continue;
        const dPlayer = Math.hypot(z.x - state.player.x, z.y - state.player.y);
        if (dPlayer > 520) continue;
        const sx = toScreenX(z.x);
        const sy = toScreenY(z.y);
        if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

        const isAggressive = z.state === 'chase' || z.state === 'bashing' || z.state === 'windup' || z.kind === 'mutant';
        const glintAlpha = Math.min(0.95, darkness * (isAggressive ? 0.95 : 0.42 + (1 - dPlayer / 520) * 0.35));
        const eyeDist = z.kind === 'mutant' ? 4.8 : 3.9;
        const ex = sx + Math.cos(z.angle) * (z.kind === 'mutant' ? 8.8 : 6.8);
        const ey = sy + Math.sin(z.angle) * (z.kind === 'mutant' ? 8.8 : 6.8);
        const px = -Math.sin(z.angle) * eyeDist;
        const py = Math.cos(z.angle) * eyeDist;

        ctx.globalAlpha = glintAlpha;
        ctx.fillStyle = z.kind === 'mutant' ? '#EF4444' : isAggressive ? '#DC2626' : '#E2E8F0';
        ctx.beginPath();
        ctx.arc(ex - px, ey - py, z.kind === 'mutant' ? 2.1 : 1.5, 0, Math.PI * 2);
        ctx.arc(ex + px, ey + py, z.kind === 'mutant' ? 2.1 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if (hasFlame) {
        drawWarmTint(state.player.x, state.player.y, 92 + flicker * 0.4, 'rgba(251, 146, 60, 0.34)');
      }
      for (const p of state.props) {
        if (p.kind !== 'streetlight') continue;
        if (p.x < vLeft || p.x > vRight || p.y < vTop || p.y > vBottom) continue;
        drawWarmTint(p.x, p.y, 135, 'rgba(253, 224, 71, 0.16)');
      }
      for (const s of state.structures) {
        if ((s.kind !== 'campfire' && s.kind !== 'lantern') || s.lit === false) continue;
        if (s.x + s.w < vLeft || s.x > vRight || s.y + s.h < vTop || s.y > vBottom) continue;
        drawWarmTint(
          s.x + s.w * 0.5,
          s.y + s.h * 0.5,
          (s.kind === 'lantern' ? 235 : 210) + (s.kind === 'lantern' ? 0 : flicker),
          s.kind === 'lantern' ? 'rgba(253, 224, 71, 0.25)' : 'rgba(251, 146, 60, 0.36)'
        );
      }
      for (const c of state.campsites) {
        if (!c.fireLit) continue;
        if (c.fireX < vLeft || c.fireX > vRight || c.fireY < vTop || c.fireY > vBottom) continue;
        drawWarmTint(c.fireX, c.fireY, 200 + flicker, 'rgba(251, 146, 60, 0.34)');
      }
      for (const o of state.obstacles) {
        if (!o.resolved && o.kind === 'fire_patch') {
          if (o.x + o.w < vLeft || o.x > vRight || o.y + o.h < vTop || o.y > vBottom) continue;
          drawWarmTint(o.x + o.w * 0.5, o.y + o.h * 0.5, 190 + flicker, 'rgba(249, 115, 22, 0.42)');
        }
      }
      for (const b of state.buildings) {
        if (b.x + b.w < vLeft || b.x > vRight || b.y + b.h < vTop || b.y > vBottom) continue;
        if (b.type === 'blacksmith') {
          const forge = b.furniture.find((f) => f.kind === 'forge');
          if (forge) {
            drawWarmTint(forge.x + forge.w * 0.5, forge.y + forge.h * 0.5, 200 + flicker, 'rgba(249, 115, 22, 0.35)');
          }
        }
        if (b.isStarterHouse) {
          const tv = b.furniture.find((f) => f.kind === 'tv');
          if (tv) {
            drawWarmTint(tv.x + tv.w * 0.5, tv.y - 24, 155 + flicker * 0.5, 'rgba(147, 197, 253, 0.24)');
          }
        }
        for (const win of b.windows) {
          drawWarmTint(win.x + win.w * 0.5, win.y + win.h * 0.5, 58, 'rgba(253, 224, 71, 0.1)');
        }
      }
      ctx.restore();
      const scatterFn = (this as unknown as { _renderBeamScatter?: () => void })._renderBeamScatter;
      if (scatterFn) {
        scatterFn();
        (this as unknown as { _renderBeamScatter?: () => void })._renderBeamScatter = undefined;
      }
    }

    // Permanent 24/7 ground-hugging ash-grey fog moving slowly across the streets (day AND night!)
    ctx.save();
    for (let f = 0; f < 5; f++) {
      const fx = ((state.elapsed * (11 + f * 4) + f * 350) % (width + 620)) - 310;
      const fy = height * (0.18 + (f % 4) * 0.24) + Math.sin(state.elapsed * 0.22 + f) * 20;
      const rad = 240 + (f % 3) * 80;
      const fg = ctx.createRadialGradient(fx, fy, 12, fx, fy, rad);
      fg.addColorStop(0, f % 2 === 0 ? 'rgba(92, 98, 106, 0.11)' : 'rgba(66, 26, 30, 0.065)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Survival Horror Grade: Cold desaturated dread tint, permanent heavy edge vignette (tighter indoors/night), & ash
    ctx.save();
    if (lightning > 0.1) {
      ctx.fillStyle = `rgba(191, 219, 254, ${(lightning * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Heavy permanent black/crimson claustrophobic edge vignette (closes in tighter indoors & at night!)
    const beatSpeed = 1.6 + fearLevel * 3.8;
    const heartbeatPulse = Math.pow(Math.max(0, Math.sin(state.elapsed * beatSpeed * Math.PI)), 4);
    const indoorTighten = playerInside ? 0.055 : 0;
    const vigInner = Math.max(width * 0.09, width * (0.26 - indoorTighten - fearLevel * 0.1));
    const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, vigInner, width * 0.5, height * 0.5, Math.max(width, height) * 0.61);
    const edgeRed = Math.round(108 * fearLevel + 28 * heartbeatPulse * fearLevel);
    const edgeAlpha = Math.min(0.94, 0.56 + (playerInside ? 0.12 : 0) + darkness * 0.22 + fearLevel * 0.16 + heartbeatPulse * fearLevel * 0.1);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.55, `rgba(${Math.round(edgeRed * 0.2)}, 2, 5, ${(edgeAlpha * 0.42).toFixed(3)})`);
    vig.addColorStop(1, `rgba(${edgeRed}, 3, 6, ${edgeAlpha.toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Drifting ash / dust motes in the air for grim desolate atmosphere (day & night)
    ctx.fillStyle = `rgba(186, 192, 200, ${(0.18 + darkness * 0.14).toFixed(3)})`;
    for (let a = 0; a < 18; a++) {
      const ax = ((state.elapsed * (12 + (a % 5) * 6) + a * 173 + Math.sin(state.elapsed * 0.6 + a) * 28) % Math.max(1, width + 40)) - 20;
      const ay = ((state.elapsed * (7 + (a % 4) * 3) + a * 97) % Math.max(1, height + 20)) - 10;
      const ar = a % 4 === 0 ? 2.2 : 1.3;
      ctx.beginPath();
      ctx.arc(ax, ay, ar, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle analog horror grain flickers across frame
    const gSeed = Math.floor(state.elapsed * 20);
    ctx.fillStyle = `rgba(255,255,255,${(0.018 + fearLevel * 0.025).toFixed(3)})`;
    for (let g = 0; g < (fearLevel > 0.3 ? 16 : 9); g++) {
      const gx = (gSeed * 73 + g * 197) % Math.max(1, width);
      const gy = (gSeed * 41 + g * 113) % Math.max(1, height);
      ctx.fillRect(gx, gy, 24 + ((gSeed + g * 19) % 85), 1.2);
    }
    ctx.restore();
  }

  private drawWorldObstacle(ctx: CanvasRenderingContext2D, o: WorldObstacle, elapsed: number): void {
    ctx.save();
    this.setCartoonStroke(ctx, 2.8);

    switch (o.kind) {
      case 'padlock_gate':
      case 'metal_gate': {
        ctx.fillStyle = o.kind === 'padlock_gate' ? '#4A3222' : '#353A42';
        this.roundRect(ctx, o.x, o.y, o.w, o.h, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6B7280';
        ctx.fillRect(o.x + 8, o.y + 4, 8, o.h - 8);
        ctx.fillRect(o.x + o.w - 16, o.y + 4, 8, o.h - 8);
        if (o.kind === 'padlock_gate') {
          ctx.fillStyle = '#8C6D32';
          ctx.beginPath();
          ctx.arc(o.x + o.w * 0.5, o.y + o.h * 0.5, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'wire_mesh': {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
        this.roundRect(ctx, o.x, o.y, o.w, o.h, 4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        for (let wx = o.x + 8; wx < o.x + o.w; wx += 10) {
          ctx.moveTo(wx, o.y);
          ctx.lineTo(wx - 4, o.y + o.h);
        }
        ctx.stroke();
        break;
      }
      case 'cracked_wall':
      case 'secret_wall': {
        ctx.fillStyle = o.kind === 'secret_wall' && o.discovered ? '#60A5FA' : '#78716C';
        this.roundRect(ctx, o.x, o.y, o.w, o.h, 4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(o.x + 12, o.y + 3);
        ctx.lineTo(o.x + 24, o.y + 12);
        ctx.lineTo(o.x + 18, o.y + o.h - 3);
        ctx.stroke();
        break;
      }
      case 'cardboard_box': {
        ctx.fillStyle = '#6E5233';
        this.roundRect(ctx, o.x, o.y, o.w, o.h, 4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(o.x, o.y + o.h * 0.5);
        ctx.lineTo(o.x + o.w, o.y + o.h * 0.5);
        ctx.stroke();
        break;
      }
      case 'military_crate': {
        ctx.fillStyle = '#334022';
        this.roundRect(ctx, o.x, o.y, o.w, o.h, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#857338';
        ctx.fillRect(o.x + o.w * 0.5 - 8, o.y + o.h * 0.5 - 3, 16, 6);
        break;
      }
      case 'rubble_pile':
      case 'stone_rock': {
        ctx.fillStyle = o.kind === 'stone_rock' ? '#64748B' : '#78716C';
        ctx.beginPath();
        ctx.ellipse(o.x + o.w * 0.5, o.y + o.h * 0.5, o.w * 0.48, o.h * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#94A3B8';
        ctx.beginPath();
        ctx.arc(o.x + o.w * 0.35, o.y + o.h * 0.4, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'dig_spot': {
        ctx.fillStyle = '#4A311E';
        ctx.beginPath();
        ctx.ellipse(o.x + o.w * 0.5, o.y + o.h * 0.5, o.w * 0.48, o.h * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#9C8A5E';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(o.x + 12, o.y + 10);
        ctx.lineTo(o.x + o.w - 12, o.y + o.h - 10);
        ctx.moveTo(o.x + o.w - 12, o.y + 10);
        ctx.lineTo(o.x + 12, o.y + o.h - 10);
        ctx.stroke();
        break;
      }
      case 'bush_pile': {
        ctx.fillStyle = '#2E3B1E';
        ctx.beginPath();
        ctx.arc(o.x + o.w * 0.35, o.y + o.h * 0.5, 13, 0, Math.PI * 2);
        ctx.arc(o.x + o.w * 0.65, o.y + o.h * 0.45, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'fuse_box':
      case 'broken_radio':
      case 'generator': {
        ctx.fillStyle = o.kind === 'generator' ? (o.powered ? '#284A32' : '#5C2224') : '#383E47';
        this.roundRect(ctx, o.x, o.y, o.w, o.h, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = o.powered ? '#4B8E5C' : '#9E7D34';
        ctx.beginPath();
        ctx.arc(o.x + o.w - 9, o.y + 9, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'electric_trap': {
        if (!o.discovered) {
          ctx.globalAlpha = 0.22;
        }
        ctx.fillStyle = '#2D424F';
        this.roundRect(ctx, o.x, o.y, o.w, o.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#6B99B0';
        ctx.beginPath();
        ctx.moveTo(o.x + 8, o.y + 8);
        ctx.lineTo(o.x + o.w - 8, o.y + o.h - 8);
        ctx.stroke();
        break;
      }
      case 'water_pipe': {
        ctx.fillStyle = '#364A57';
        this.roundRect(ctx, o.x, o.y + 6, o.w, 12, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#732A2A';
        ctx.beginPath();
        ctx.arc(o.x + o.w * 0.5, o.y + 12, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'gas_puddle': {
        ctx.fillStyle = 'rgba(132, 204, 22, 0.55)';
        ctx.beginPath();
        ctx.ellipse(o.x + o.w * 0.5, o.y + o.h * 0.5, o.w * 0.5, o.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(24, 19, 32, 0.45)';
        ctx.stroke();
        break;
      }
      case 'fire_patch': {
        const flick = Math.sin(elapsed * 14 + o.x) * 4;
        ctx.fillStyle = '#EA580C';
        ctx.beginPath();
        ctx.arc(o.x + o.w * 0.5, o.y + o.h * 0.5, 22 + flick * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(o.x + o.w * 0.5, o.y + o.h * 0.5 - 3, 12 + flick * 0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'corpse_pile': {
        ctx.fillStyle = '#4D7C0F';
        this.roundRect(ctx, o.x, o.y + 8, o.w, o.h - 10, 8);
        ctx.fill();
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  }

  private drawBuildingInterior(ctx: CanvasRenderingContext2D, b: Building, elapsed: number): void {
    ctx.fillStyle = b.floorColor;
    ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
    // Dark grime wash so no interior floor ever looks spotless or bright
    ctx.fillStyle = 'rgba(18, 15, 20, 0.26)';
    ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);

    ctx.strokeStyle = 'rgba(12, 10, 14, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let fx = b.x + 36; fx < b.x + b.w - 16; fx += 36) {
      ctx.moveTo(fx, b.y + 12);
      ctx.lineTo(fx, b.y + b.h - 12);
    }
    ctx.stroke();

    // Floor cracks, dust stains & faint drag smudges
    ctx.fillStyle = 'rgba(12, 10, 14, 0.22)';
    ctx.beginPath();
    ctx.ellipse(b.x + b.w * 0.28, b.y + b.h * 0.62, 32, 14, 0.4, 0, Math.PI * 2);
    ctx.ellipse(b.x + b.w * 0.72, b.y + b.h * 0.34, 24, 11, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 8, 12, 0.38)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(b.x + 34, b.y + 48);
    ctx.lineTo(b.x + 62, b.y + 62);
    ctx.lineTo(b.x + 74, b.y + 54);
    ctx.stroke();

    for (const f of b.furniture) {
      this.drawFurniture(ctx, f, elapsed);
    }

    this.setCartoonStroke(ctx, 3.2);
    for (const w of b.walls) {
      ctx.fillStyle = b.type === 'blacksmith' ? '#3B3632' : '#40444A';
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    for (const win of b.windows) {
      // Dusty cracked dark slate glass instead of bright sky-blue gloss
      ctx.fillStyle = '#33414D';
      ctx.fillRect(win.x, win.y, win.w, win.h);
      ctx.strokeRect(win.x, win.y, win.w, win.h);
      ctx.strokeStyle = 'rgba(180, 190, 200, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(win.x + 6, win.y + 4);
      ctx.lineTo(win.x + Math.min(20, win.w - 6), win.y + win.h - 4);
      ctx.stroke();
      this.setCartoonStroke(ctx, 3.2);
      if (win.barred) {
        ctx.fillStyle = '#1F242B';
        ctx.fillRect(win.x + 12, win.y, 4, win.h);
        ctx.fillRect(win.x + win.w - 16, win.y, 4, win.h);
      }
    }

    for (const d of b.doors) {
      const maxHp = getDoorMaxHp(d);
      const curHp = d.broken ? 0 : (d.hp ?? maxHp);
      ctx.save();
      if (d.broken) {
        // Jagged splintered frame stubs left permanently open until repaired
        ctx.fillStyle = '#78350F';
        this.setCartoonStroke(ctx, 2.5);
        if (d.horizontal) {
          ctx.fillRect(d.x, d.y + 2, 11, d.h - 4);
          ctx.strokeRect(d.x, d.y + 2, 11, d.h - 4);
          ctx.fillRect(d.x + d.w - 11, d.y + 2, 11, d.h - 4);
          ctx.strokeRect(d.x + d.w - 11, d.y + 2, 11, d.h - 4);
          ctx.fillStyle = '#B45309';
          ctx.fillRect(d.x + 16, d.y + d.h + 4, 14, 5);
          ctx.fillRect(d.x + 34, d.y - 7, 11, 5);
        } else {
          ctx.fillRect(d.x + 2, d.y, d.w - 4, 11);
          ctx.strokeRect(d.x + 2, d.y, d.w - 4, 11);
          ctx.fillRect(d.x + 2, d.y + d.h - 11, d.w - 4, 11);
          ctx.strokeRect(d.x + 2, d.y + d.h - 11, d.w - 4, 11);
          ctx.fillStyle = '#B45309';
          ctx.fillRect(d.x + d.w + 4, d.y + 18, 5, 13);
          ctx.fillRect(d.x - 8, d.y + 32, 5, 12);
        }
        ctx.restore();
        continue;
      }

      const shaking = d.bashFlash && d.bashFlash > 0;
      const jitterX = shaking ? Math.sin(performance.now() * 0.08) * 3 : 0;
      const jitterY = shaking ? Math.cos(performance.now() * 0.09) * 3 : 0;
      ctx.translate(d.x + jitterX, d.y + jitterY);
      if (d.open) {
        if (d.horizontal) ctx.rotate(-Math.PI * 0.45);
        else ctx.rotate(Math.PI * 0.45);
      }
      ctx.fillStyle = shaking ? '#F59E0B' : d.welded ? '#475569' : d.locked ? '#7C2D12' : '#92400E';
      ctx.fillRect(0, 0, d.w, d.h);
      this.setCartoonStroke(ctx, 3);
      ctx.strokeRect(0, 0, d.w, d.h);
      ctx.fillStyle = d.alarmInspected && d.alarmed && !d.alarmDisarmed ? '#EF4444' : d.locked ? '#94A3B8' : '#FBBF24';
      ctx.beginPath();
      ctx.arc(d.horizontal ? d.w - 9 : d.w * 0.5, d.horizontal ? d.h * 0.5 : d.h - 9, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle door durability bar when damaged
      if (curHp < maxHp) {
        const cx = d.x + d.w * 0.5;
        const cy = d.y - 10;
        const bw = 34;
        const ratio = Math.max(0, curHp / maxHp);
        ctx.save();
        ctx.fillStyle = INK;
        ctx.fillRect(cx - bw * 0.5 - 1, cy - 1, bw + 2, 6);
        ctx.fillStyle = ratio > 0.45 ? '#F59E0B' : '#EF4444';
        ctx.fillRect(cx - bw * 0.5, cy, bw * ratio, 4);
        ctx.restore();
      }
    }
  }

  private drawFurniture(ctx: CanvasRenderingContext2D, f: FurnitureObj, elapsed: number): void {
    ctx.save();
    this.setCartoonStroke(ctx, 2.8);
    if (f.disassembled) {
      ctx.fillStyle = '#78350F';
      this.roundRect(ctx, f.x + 4, f.y + 4, f.w - 8, 8, 3);
      ctx.fill();
      ctx.stroke();
      this.roundRect(ctx, f.x + 8, f.y + 16, f.w - 16, 7, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    const isLooted = f.lootable && f.looted && f.kind !== 'blueprint_table';
    ctx.globalAlpha = isLooted ? 0.68 : 1;

    switch (f.kind) {
      case 'bed': {
        ctx.fillStyle = '#402B1E';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isLooted ? '#3B3F45' : '#3E4D59';
        this.roundRect(ctx, f.x + 20, f.y + 4, f.w - 24, f.h - 8, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#8C8981';
        this.roundRect(ctx, f.x + 5, f.y + 7, 14, f.h - 14, 4);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'sofa': {
        ctx.fillStyle = isLooted ? '#421C1C' : '#592323';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isLooted ? '#522222' : '#6E2B2B';
        this.roundRect(ctx, f.x + 8, f.y + 8, f.w - 16, f.h - 14, 5);
        ctx.fill();
        break;
      }
      case 'fridge': {
        if (isLooted) {
          ctx.fillStyle = '#1B2026';
          this.roundRect(ctx, f.x, f.y, f.w, f.h, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#5B626B';
          ctx.fillRect(f.x + 5, f.y + f.h * 0.45, f.w - 10, 3);
          ctx.fillStyle = '#6E7378';
          this.roundRect(ctx, f.x + 2, f.y + f.h - 2, f.w * 0.72, 11, 3);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#73787C';
          this.roundRect(ctx, f.x, f.y, f.w, f.h, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#8A8F91';
          ctx.fillRect(f.x + 5, f.y + 5, 7, f.h - 12);
        }
        break;
      }
      case 'gurney': {
        ctx.fillStyle = isLooted ? '#5B6166' : '#787E82';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isLooted ? '#4D5257' : '#7A2424';
        ctx.fillRect(f.x + f.w * 0.45, f.y + 10, 14, 4);
        ctx.fillRect(f.x + f.w * 0.45 + 5, f.y + 5, 4, 14);
        break;
      }
      case 'med_shelf': {
        ctx.fillStyle = isLooted ? '#52575C' : '#6E7375';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 4);
        ctx.fill();
        ctx.stroke();
        if (isLooted) {
          ctx.fillStyle = '#2B3036';
          ctx.fillRect(f.x + 8, f.y + 8, f.w - 16, f.h - 16);
        } else {
          ctx.fillStyle = '#335946';
          ctx.fillRect(f.x + 8, f.y + 6, 12, f.h - 12);
          ctx.fillStyle = '#702A2A';
          ctx.fillRect(f.x + 28, f.y + 6, 12, f.h - 12);
          ctx.fillStyle = '#37505E';
          ctx.fillRect(f.x + 48, f.y + 6, 12, f.h - 12);
        }
        break;
      }
      case 'tactical_box': {
        ctx.fillStyle = isLooted ? '#262D35' : '#313F20';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 5);
        ctx.fill();
        ctx.stroke();
        if (isLooted) {
          ctx.fillStyle = '#0D1117';
          ctx.fillRect(f.x + 6, f.y + 6, f.w - 12, f.h - 12);
          ctx.fillStyle = '#3B424A';
          ctx.fillRect(f.x + 2, f.y - 6, f.w - 4, 8);
          ctx.strokeRect(f.x + 2, f.y - 6, f.w - 4, 8);
        } else {
          ctx.fillStyle = '#8A7434';
          ctx.fillRect(f.x + f.w * 0.5 - 8, f.y + f.h * 0.5 - 3, 16, 6);
        }
        break;
      }
      case 'forge': {
        ctx.fillStyle = '#44403C';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 8);
        ctx.fill();
        ctx.stroke();
        const pulse = 0.8 + Math.sin(elapsed * 8) * 0.2;
        ctx.fillStyle = '#EA580C';
        ctx.beginPath();
        ctx.arc(f.x + f.w * 0.5, f.y + f.h * 0.5, 16 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(f.x + f.w * 0.5, f.y + f.h * 0.5, 8 * pulse, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'anvil': {
        ctx.fillStyle = '#334155';
        this.roundRect(ctx, f.x + 6, f.y + 4, f.w - 12, f.h - 8, 6);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(f.x + 12, f.y + 9);
        ctx.lineTo(f.x + f.w - 14, f.y + 9);
        ctx.stroke();
        break;
      }
      case 'blueprint_table': {
        ctx.fillStyle = '#4D2B17';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = f.looted ? '#495D6E' : '#2C4961';
        this.roundRect(ctx, f.x + 10, f.y + 7, f.w - 20, f.h - 14, 3);
        ctx.fill();
        ctx.stroke();
        if (!f.looted) {
          const bob = Math.sin(elapsed * 3.5) * 1.6;
          ctx.fillStyle = '#B89B4C';
          ctx.beginPath();
          ctx.arc(f.x + f.w * 0.5, f.y + f.h * 0.5 + bob, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'tv': {
        ctx.fillStyle = '#1B2026';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 4);
        ctx.fill();
        ctx.stroke();
        const staticBright = 0.45 + Math.sin(elapsed * 29) * 0.22;
        ctx.fillStyle = `rgba(128, 152, 176, ${staticBright.toFixed(2)})`;
        ctx.fillRect(f.x + 6, f.y + 4, f.w - 12, f.h - 10);
        // Tiny blinking red power LED
        ctx.fillStyle = Math.sin(elapsed * 6) > 0 ? '#DC2626' : '#450A0A';
        ctx.beginPath();
        ctx.arc(f.x + f.w - 8, f.y + f.h - 3, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        ctx.fillStyle =
          f.kind === 'counter' || f.kind === 'register'
            ? isLooted ? '#3F2A1A' : '#573F23'
            : f.kind === 'shelf'
              ? isLooted ? '#2F343B' : '#434A52'
              : f.kind === 'scrap_rack'
                ? '#343A40'
                : f.kind === 'toilet' || f.kind === 'sink'
                  ? '#82868A'
                  : isLooted ? '#422B1A' : '#5C3C22';
        this.roundRect(ctx, f.x, f.y, f.w, f.h, 5);
        ctx.fill();
        ctx.stroke();
        if (isLooted && (f.kind === 'desk' || f.kind === 'register' || f.kind === 'counter')) {
          ctx.fillStyle = '#14171C';
          ctx.fillRect(f.x + f.w * 0.3, f.y + f.h - 2, f.w * 0.4, 7);
          ctx.strokeRect(f.x + f.w * 0.3, f.y + f.h - 2, f.w * 0.4, 7);
        }
      }
    }

    if (f.lootable && !f.looted && f.kind !== 'blueprint_table') {
      const pulse = 2.8 + Math.sin(elapsed * 4.5 + f.x) * 0.9;
      ctx.fillStyle = 'rgba(202, 178, 120, 0.85)';
      ctx.beginPath();
      ctx.arc(f.x + f.w - 6, f.y + 6, pulse, 0, Math.PI * 2);
      ctx.fill();
      this.setCartoonStroke(ctx, 1.8);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBuildingRoof(ctx: CanvasRenderingContext2D, b: Building): void {
    ctx.save();
    ctx.globalAlpha = b.roofAlpha;

    const pad = 10;
    ctx.fillStyle = 'rgba(8, 6, 12, 0.44)';
    this.roundRect(ctx, b.x - pad + 10, b.y - pad + 12, b.w + pad * 2, b.h + pad * 2, 8);
    ctx.fill();

    this.setCartoonStroke(ctx, 3.6);

    ctx.fillStyle = b.roofColor;
    this.roundRect(ctx, b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2, 8);
    ctx.fill();
    ctx.stroke();

    // Heavy grime/tar weathering instead of bright white roof gloss
    ctx.fillStyle = 'rgba(12, 10, 14, 0.34)';
    this.roundRect(ctx, b.x - pad + 3, b.y - pad + 3, b.w + pad * 2 - 6, b.h + pad * 2 - 6, 6);
    ctx.fill();

    ctx.strokeStyle = 'rgba(10, 8, 12, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let sx = b.x + 28; sx < b.x + b.w - 20; sx += 44) {
      ctx.moveTo(sx, b.y - pad + 6);
      ctx.lineTo(sx, b.y + b.h + pad - 6);
    }
    ctx.stroke();

    // Rust stains, moss blotches, & roof cracks
    ctx.fillStyle = 'rgba(82, 34, 22, 0.28)';
    ctx.beginPath();
    ctx.ellipse(b.x + b.w * 0.26, b.y + b.h * 0.28, 34, 18, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(34, 48, 28, 0.32)';
    ctx.beginPath();
    ctx.ellipse(b.x + b.w * 0.74, b.y + b.h * 0.72, 28, 20, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 6, 10, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(b.x + b.w * 0.42, b.y + 18);
    ctx.lineTo(b.x + b.w * 0.48, b.y + 42);
    ctx.lineTo(b.x + b.w * 0.44, b.y + 62);
    ctx.stroke();

    this.setCartoonStroke(ctx, 3.6);
    ctx.beginPath();
    ctx.moveTo(b.x + 10, b.y + b.h * 0.5);
    ctx.lineTo(b.x + b.w - 10, b.y + b.h * 0.5);
    ctx.stroke();

    if (b.type === 'house' || b.type === 'apartment' || b.type === 'blacksmith') {
      const chX = b.x + 28;
      const chY = b.y + 24;
      ctx.fillStyle = b.type === 'blacksmith' ? '#2E2A28' : '#572222';
      this.roundRect(ctx, chX, chY, 34, 34, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.type === 'blacksmith' ? '#B45309' : '#111318';
      this.roundRect(ctx, chX + 8, chY + 8, 18, 18, 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#5B6068';
      this.roundRect(ctx, b.x + 30, b.y + 26, 46, 36, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x + 53, b.y + 44, 11, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (b.type === 'blacksmith') {
      ctx.fillStyle = '#78481A';
      ctx.beginPath();
      ctx.arc(b.x + b.w * 0.5, b.y + b.h * 0.5, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2A221E';
      this.roundRect(ctx, b.x + b.w * 0.5 - 50, b.y + b.h * 0.5 + 24, 100, 24, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D6D3D1';
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HERRERÍA', b.x + b.w * 0.5, b.y + b.h * 0.5 + 36);
    } else if (b.type === 'hospital') {
      ctx.fillStyle = '#9CA3AF';
      this.roundRect(ctx, b.x + b.w * 0.5 - 22, b.y + b.h * 0.5 - 22, 44, 44, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7F1D1D';
      ctx.fillRect(b.x + b.w * 0.5 - 12, b.y + b.h * 0.5 - 4, 24, 8);
      ctx.fillRect(b.x + b.w * 0.5 - 4, b.y + b.h * 0.5 - 12, 8, 24);
    } else if (b.type === 'police') {
      ctx.fillStyle = '#7A6326';
      ctx.beginPath();
      ctx.arc(b.x + b.w * 0.5, b.y + b.h * 0.5, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EFF6FF';
      this.roundRect(ctx, b.x + b.w * 0.5 - 50, b.y + b.h * 0.5 + 24, 100, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('COMISARÍA', b.x + b.w * 0.5, b.y + b.h * 0.5 + 35);
    } else if (b.type === 'supermarket') {
      ctx.fillStyle = '#FEF3C7';
      this.roundRect(ctx, b.x + b.w * 0.5 - 56, b.y + b.h * 0.5 - 14, 112, 28, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MERCADO', b.x + b.w * 0.5, b.y + b.h * 0.5);
    }

    ctx.restore();
  }

  private drawPlayerStructure(ctx: CanvasRenderingContext2D, s: PlayerStructure, elapsed: number): void {
    ctx.save();
    this.setCartoonStroke(ctx, 3.2);
    if (s.kind === 'fence') {
      ctx.fillStyle = '#A16207';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CA8A04';
      ctx.fillRect(s.x + 6, s.y + 4, 10, s.h - 8);
      ctx.fillRect(s.x + s.w - 16, s.y + 4, 10, s.h - 8);
      ctx.strokeRect(s.x + 6, s.y + 4, 10, s.h - 8);
      ctx.strokeRect(s.x + s.w - 16, s.y + 4, 10, s.h - 8);
    } else if (s.kind === 'wall') {
      ctx.fillStyle = '#475569';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(s.x + 8, s.y + s.h * 0.5, 3, 0, Math.PI * 2);
      ctx.arc(s.x + s.w - 8, s.y + s.h * 0.5, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'barbed') {
      ctx.fillStyle = '#78350F';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let bx = s.x + 6; bx < s.x + s.w - 4; bx += 12) {
        ctx.moveTo(bx, s.y);
        ctx.lineTo(bx + 6, s.y + s.h);
        ctx.moveTo(bx + 6, s.y);
        ctx.lineTo(bx, s.y + s.h);
      }
      ctx.stroke();
    } else if (s.kind === 'trench') {
      ctx.fillStyle = '#292524';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 6);
      ctx.fill();
      ctx.stroke();
    } else if (s.kind === 'brick_wall') {
      ctx.fillStyle = '#9A3412';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FED7AA';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x + 2, s.y + s.h * 0.5);
      ctx.lineTo(s.x + s.w - 2, s.y + s.h * 0.5);
      ctx.moveTo(s.x + s.w * 0.35, s.y + 2);
      ctx.lineTo(s.x + s.w * 0.35, s.y + s.h * 0.5);
      ctx.moveTo(s.x + s.w * 0.65, s.y + s.h * 0.5);
      ctx.lineTo(s.x + s.w * 0.65, s.y + s.h - 2);
      ctx.stroke();
    } else if (s.kind === 'wood_door') {
      ctx.save();
      if (s.isOpen) {
        ctx.translate(s.x, s.y);
        ctx.rotate(-Math.PI * 0.45);
        ctx.translate(-s.x, -s.y);
      }
      ctx.fillStyle = '#92400E';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(s.x + s.w - 10, s.y + s.h * 0.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (s.kind === 'metal_gate') {
      ctx.save();
      if (s.isOpen) {
        ctx.translate(s.x, s.y);
        ctx.rotate(-Math.PI * 0.45);
        ctx.translate(-s.x, -s.y);
      }
      ctx.fillStyle = '#334155';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(s.x + 8, s.y + 4, s.w - 16, 4);
      ctx.restore();
    } else if (s.kind === 'wire_fence') {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let bx = s.x + 8; bx < s.x + s.w - 4; bx += 10) {
        ctx.moveTo(bx, s.y + 1);
        ctx.lineTo(bx + 5, s.y + s.h - 1);
      }
      ctx.stroke();
    } else if (s.kind === 'chest') {
      ctx.fillStyle = '#78350F';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(s.x + s.w * 0.5 - 5, s.y + s.h * 0.45, 10, 8);
      ctx.strokeRect(s.x + s.w * 0.5 - 5, s.y + s.h * 0.45, 10, 8);
    } else if (s.kind === 'lantern') {
      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.5;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = s.lit !== false ? '#FEF08A' : '#475569';
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'roof') {
      ctx.globalAlpha = s.roofAlpha ?? 0.92;
      ctx.fillStyle = '#5B4636';
      this.roundRect(ctx, s.x, s.y, s.w, s.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(24, 19, 32, 0.25)';
      ctx.lineWidth = 2;
      for (let ry = s.y + 20; ry < s.y + s.h - 12; ry += 22) {
        ctx.beginPath();
        ctx.moveTo(s.x + 6, ry);
        ctx.lineTo(s.x + s.w - 6, ry);
        ctx.stroke();
      }
    } else if (s.kind === 'campfire') {
      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.5;
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (s.lit !== false) {
        const flick = Math.sin(elapsed * 12) * 3;
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + flick * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(cx, cy - 2, 6 + flick * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (s.hp < s.maxHp && s.kind !== 'campfire' && s.kind !== 'roof' && s.kind !== 'lantern') {
      const ratio = Math.max(0, s.hp / s.maxHp);
      ctx.fillStyle = INK;
      ctx.fillRect(s.x, s.y - 10, s.w, 6);
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(s.x + 1, s.y - 9, (s.w - 2) * ratio, 4);
    }
    ctx.restore();
  }

  private drawBuildPreview(ctx: CanvasRenderingContext2D, pv: RenderContextState['buildPreview']): void {
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.fillStyle = pv.valid ? '#22C55E' : '#EF4444';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    const dims: Record<PlayerStructure['kind'], { w: number; h: number }> = {
      fence: { w: 72, h: 20 },
      wall: { w: 72, h: 24 },
      brick_wall: { w: 76, h: 26 },
      wood_door: { w: 64, h: 20 },
      metal_gate: { w: 76, h: 22 },
      wire_fence: { w: 76, h: 16 },
      roof: { w: 140, h: 140 },
      campfire: { w: 42, h: 42 },
      barbed: { w: 72, h: 24 },
      trench: { w: 76, h: 34 },
      chest: { w: 44, h: 34 },
      lantern: { w: 28, h: 28 },
    };
    const { w, h } = dims[pv.kind];
    this.roundRect(ctx, pv.x - w * 0.5, pv.y - h * 0.5, w, h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawWorldProp(ctx: CanvasRenderingContext2D, p: WorldProp, elapsed: number): void {
    ctx.save();
    this.setCartoonStroke(ctx, 3.2);
    if (p.hitFlash > 0) {
      ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
    }

    if (p.kind === 'tree' || p.kind === 'pine') {
      const sc = p.scale ?? 1;
      const pinePalette = ['#234B32', '#2D5A3F', '#39694A'];
      const oakPalette = ['#3F6A34', '#4D7C3F', '#6B6E3A'];
      const baseColor = p.kind === 'pine' ? pinePalette[(p.variant ?? 0) % 3] : oakPalette[(p.variant ?? 0) % 3];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(sc, sc);
      ctx.fillStyle = 'rgba(24, 19, 32, 0.22)';
      ctx.beginPath();
      ctx.ellipse(4, 10, 26, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(0, 4, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = baseColor;
      ctx.beginPath();
      ctx.arc(0, -4, p.kind === 'pine' ? 24 : 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(-6, -10, p.kind === 'pine' ? 14 : 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'scrap_car') {
      const vt = p.vehicleType ?? 'sedan';
      const w = vt === 'cargo_truck' ? 86 : vt === 'van' || vt === 'ambulance' ? 74 : vt === 'pickup' ? 70 : 64;
      const h = vt === 'cargo_truck' ? 42 : 36;
      const bodyColor =
        p.doorForced
          ? '#475569'
          : vt === 'ambulance'
            ? '#F8FAFC'
            : vt === 'police_car'
              ? '#1E293B'
              : vt === 'cargo_truck'
                ? '#65A30D'
                : vt === 'pickup'
                  ? '#9A3412'
                  : vt === 'van'
                    ? '#CBD5E1'
                    : '#64748B';

      if (!p.tiresTaken) {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(p.x - w * 0.38, p.y - h * 0.5 - 4, 12, 6);
        ctx.fillRect(p.x + w * 0.38 - 12, p.y - h * 0.5 - 4, 12, 6);
        ctx.fillRect(p.x - w * 0.38, p.y + h * 0.5 - 2, 12, 6);
        ctx.fillRect(p.x + w * 0.38 - 12, p.y + h * 0.5 - 2, 12, 6);
      }

      ctx.fillStyle = bodyColor;
      this.roundRect(ctx, p.x - w * 0.5, p.y - h * 0.5, w, h, 8);
      ctx.fill();
      ctx.stroke();

      if (vt === 'ambulance') {
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(p.x - 16, p.y - 4, 14, 8);
        ctx.fillRect(p.x - 13, p.y - 7, 8, 14);
        ctx.fillStyle = '#38BDF8';
        this.roundRect(ctx, p.x + 8, p.y - 12, 16, 24, 3);
        ctx.fill();
        ctx.stroke();
      } else if (vt === 'police_car') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(p.x - 14, p.y - h * 0.5 + 3, 28, h - 6);
        ctx.fillStyle = '#38BDF8';
        this.roundRect(ctx, p.x - 10, p.y - 12, 20, 24, 3);
        ctx.fill();
        ctx.stroke();
        // Roof lightbar
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(p.x - 3, p.y - 10, 6, 9);
        ctx.fillStyle = '#3B82F6';
        ctx.fillRect(p.x - 3, p.y + 1, 6, 9);
      } else if (vt === 'pickup') {
        ctx.fillStyle = '#292524';
        ctx.fillRect(p.x - w * 0.44, p.y - 12, 24, 24);
        ctx.fillStyle = '#38BDF8';
        this.roundRect(ctx, p.x - 2, p.y - 12, 22, 24, 3);
        ctx.fill();
        ctx.stroke();
      } else if (vt === 'cargo_truck') {
        ctx.fillStyle = '#365314';
        ctx.fillRect(p.x - w * 0.46, p.y - 16, 46, 32);
        ctx.strokeRect(p.x - w * 0.46, p.y - 16, 46, 32);
        ctx.fillStyle = '#38BDF8';
        this.roundRect(ctx, p.x + 12, p.y - 13, 20, 26, 3);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#38BDF8';
        this.roundRect(ctx, p.x - 14, p.y - 13, 28, 26, 4);
        ctx.fill();
        ctx.stroke();
      }

      // NEVER spoil armed alarms visually unless player inspected with Multimeter!
      if (p.alarmInspected && p.alarmArmed && Math.sin(elapsed * 6 + p.x) > 0.2) {
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(p.x + w * 0.32, p.y - 10, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === 'crate') {
      ctx.fillStyle = '#B45309';
      this.roundRect(ctx, p.x - 17, p.y - 17, 34, 34, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - 14, p.y - 14);
      ctx.lineTo(p.x + 14, p.y + 14);
      ctx.stroke();
    } else if (p.kind === 'streetlight') {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dumpster') {
      ctx.fillStyle = '#166534';
      this.roundRect(ctx, p.x - 18, p.y - 12, 36, 24, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1F2937';
      ctx.fillRect(p.x - 16, p.y - 10, 14, 20);
      ctx.fillRect(p.x + 2, p.y - 10, 14, 20);
      ctx.strokeRect(p.x - 16, p.y - 10, 14, 20);
      ctx.strokeRect(p.x + 2, p.y - 10, 14, 20);
    } else if (p.kind === 'bench') {
      ctx.fillStyle = '#78350F';
      this.roundRect(ctx, p.x - 20, p.y - 7, 40, 14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#92400E';
      ctx.fillRect(p.x - 18, p.y - 2, 36, 4);
    }

    ctx.restore();
  }

  private drawGroundLoot(ctx: CanvasRenderingContext2D, loot: GroundLoot, elapsed: number): void {
    const def = ITEM_DEFS[loot.itemId];
    const bob = Math.sin(elapsed * 3.5 + loot.bobPhase) * 2;
    ctx.save();
    ctx.translate(loot.x, loot.y + bob);
    this.setCartoonStroke(ctx, 2.4);

    if (def.rarity === 'rare') {
      ctx.fillStyle = 'rgba(180, 140, 56, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = def.color;
    this.roundRect(ctx, -10, -10, 20, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile): void {
    ctx.save();
    this.setCartoonStroke(ctx, 2.6);
    if (p.kind === 'phone' || p.kind === 'molotov') {
      const progress = 1 - Math.max(0, p.life / Math.max(0.01, p.maxLife));
      const arcZ = Math.sin(progress * Math.PI) * 34;

      ctx.fillStyle = 'rgba(24, 19, 32, 0.32)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(p.x, p.y - arcZ);
      ctx.rotate(p.rot ?? 0);
      if (p.kind === 'phone') {
        ctx.fillStyle = '#1E293B';
        this.roundRect(ctx, -6, -9, 12, 18, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-4, -6, 8, 11);
      } else {
        ctx.fillStyle = '#EA580C';
        this.roundRect(ctx, -5, -8, 10, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(0, -10, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const ang = Math.atan2(p.vy, p.vx);
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    if (p.kind === 'bullet' || p.kind === 'rifle_bullet') {
      ctx.fillStyle = p.kind === 'rifle_bullet' ? '#F97316' : '#FDE047';
      this.roundRect(ctx, -8, -3, p.kind === 'rifle_bullet' ? 18 : 14, 6, 3);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'match') {
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(5, -4);
      ctx.lineTo(5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCartoonCharacter(
    ctx: CanvasRenderingContext2D,
    opts: {
      x: number;
      y: number;
      angle: number;
      walkPhase: number;
      attackSwing: number;
      scale: number;
      skinColor: string;
      shirtColor: string;
      headAccessory?: 'cap_police' | 'helmet_fire' | 'helmet_military' | 'cap_chef' | 'hardhat' | 'medic_head' | 'backpack' | 'mutant';
      hairStyle?: ZombieHairStyle;
      hairColor?: string;
      faceVariant?: ZombieFaceVariant;
      expression: 'normal' | 'angry' | 'tired' | 'scared' | 'zombie';
      hitFlash: number;
      heldItemId?: string;
    }
  ): void {
    ctx.save();
    const jitterX = opts.hitFlash > 0 && opts.expression === 'zombie' ? (Math.random() - 0.5) * 4 : 0;
    const jitterY = opts.hitFlash > 0 && opts.expression === 'zombie' ? (Math.random() - 0.5) * 4 : 0;
    ctx.translate(opts.x + jitterX, opts.y + jitterY);
    ctx.scale(opts.scale, opts.scale);

    ctx.fillStyle = 'rgba(24, 19, 32, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(opts.angle);

    const stride = Math.sin(opts.walkPhase) * 9;
    const swing = opts.attackSwing > 0 ? Math.sin(opts.attackSwing * Math.PI) * 15 : 0;

    ctx.strokeStyle = INK;
    ctx.lineWidth = opts.headAccessory === 'mutant' ? 5.6 : 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 6);
    ctx.lineTo(-4 + stride, 15);
    ctx.moveTo(-4, -6);
    ctx.lineTo(-4 - stride, -15);
    ctx.stroke();

    if (opts.headAccessory === 'backpack') {
      ctx.fillStyle = '#15803D';
      this.setCartoonStroke(ctx, 3);
      this.roundRect(ctx, -18, -11, 10, 22, 4);
      ctx.fill();
      ctx.stroke();
    }

    const isZombie = opts.expression === 'zombie';
    const isMutant = opts.headAccessory === 'mutant';

    if (isZombie && opts.hitFlash <= 0) {
      // Dark dried blood splatter & torn flesh shadow beneath zombie torso
      ctx.fillStyle = isMutant ? 'rgba(90, 10, 14, 0.55)' : 'rgba(69, 10, 10, 0.38)';
      ctx.beginPath();
      ctx.ellipse(-2, 0, isMutant ? 19 : 14, isMutant ? 20 : 14, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = opts.hitFlash > 0 ? '#FFFFFF' : opts.shirtColor;
    this.setCartoonStroke(ctx, 3.4);
    if (isMutant) {
      // Hulking pale-corpse abomination torso with jagged bone spikes
      this.roundRect(ctx, -15, -17, 28, 34, 10);
      ctx.fill();
      ctx.stroke();
      // Protruding cracked dark bone spikes from shoulders/spine
      ctx.fillStyle = '#D6D3D1';
      ctx.beginPath();
      ctx.moveTo(-6, -16);
      ctx.lineTo(-14, -27);
      ctx.lineTo(-2, -16);
      ctx.moveTo(-4, 16);
      ctx.lineTo(-12, 27);
      ctx.lineTo(1, 16);
      ctx.moveTo(-13, -3);
      ctx.lineTo(-25, 0);
      ctx.lineTo(-13, 4);
      ctx.fill();
      ctx.stroke();
      // Exposed glowing crimson flesh fissures
      ctx.fillStyle = '#7F1D1D';
      ctx.beginPath();
      ctx.ellipse(-2, 8, 6.5, 4, 0.4, 0, Math.PI * 2);
      ctx.ellipse(-4, -9, 5, 3, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      // Mature stylized survival-horror shoulders/torso proportions (22x28)
      this.roundRect(ctx, -11, -14, 22, 28, 7);
      ctx.fill();
      ctx.stroke();
      if (isZombie && opts.hitFlash <= 0) {
        // Dark torn fabric rips & dried gore stains on chest/shoulder
        ctx.fillStyle = '#450A0A';
        ctx.beginPath();
        ctx.ellipse(3, -5, 5.5, 3.5, 0.4, 0, Math.PI * 2);
        ctx.ellipse(-2, 7, 6.2, 4, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#181216';
        ctx.fillRect(-7, -2, 11, 2);
        ctx.fillRect(-4, 4, 8, 1.8);
      }
    }

    if (opts.hitFlash <= 0) {
      if (opts.headAccessory === 'cap_police') {
        ctx.fillStyle = '#92400E';
        ctx.beginPath();
        ctx.arc(3, -6, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (opts.headAccessory === 'helmet_fire') {
        ctx.fillStyle = '#A16207';
        ctx.fillRect(-9, -11, 4, 22);
        ctx.fillStyle = '#64748B';
        ctx.fillRect(-7, -11, 2, 22);
      } else if (opts.headAccessory === 'helmet_military') {
        ctx.fillStyle = '#1A2016';
        ctx.beginPath();
        ctx.arc(-4, -5, 4, 0, Math.PI * 2);
        ctx.arc(3, 6, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (opts.headAccessory === 'medic_head') {
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(2, 0, 8, -Math.PI * 0.6, Math.PI * 0.6);
        ctx.stroke();
        ctx.fillStyle = '#7F1D1D';
        ctx.fillRect(-2, -6, 7, 3);
        ctx.fillRect(0, -8, 3, 7);
      } else if (opts.headAccessory === 'cap_chef') {
        ctx.fillStyle = '#94A3B8';
        this.roundRect(ctx, -2, -9, 10, 18, 3);
        ctx.fill();
      } else if (opts.headAccessory === 'hardhat') {
        ctx.fillStyle = '#A16207';
        ctx.fillRect(-8, -9, 12, 3);
        ctx.fillRect(-8, 6, 12, 3);
      }
    }

    if (!isZombie) {
      // Subtle weathered jacket seam shading (no glossy cartoon sheen)
      ctx.fillStyle = 'rgba(18, 14, 24, 0.16)';
      ctx.fillRect(-9, -12, 6, 24);
    }

    const rightArmLen = isMutant ? 29 : isZombie ? 22 : 17;
    ctx.strokeStyle = INK;
    ctx.lineWidth = isMutant ? 7.5 : 4.2;
    ctx.beginPath();
    if (isZombie) {
      // Unnaturally long reaching arms hungry for flesh
      ctx.moveTo(2, -13);
      ctx.lineTo(19 + stride * 0.35 + swing * 0.5, -13 + swing * 0.2);
      ctx.moveTo(2, 13);
      ctx.lineTo(rightArmLen + swing, 10 - swing * 0.4);
    } else {
      ctx.moveTo(2, -13);
      ctx.lineTo(12 - stride * 0.4, -15);
      ctx.moveTo(2, 13);
      ctx.lineTo(rightArmLen + swing, 11 - swing * 0.4);
    }
    ctx.stroke();

    // Clawed bloody zombie hands
    if (isZombie) {
      const drawClaw = (hx: number, hy: number, r: number) => {
        ctx.fillStyle = isMutant ? '#7F1D1D' : opts.skinColor;
        this.setCartoonStroke(ctx, 2.2);
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Jagged blood-tipped claws reaching forward
        ctx.strokeStyle = '#991B1B';
        ctx.lineWidth = isMutant ? 2.8 : 1.9;
        ctx.beginPath();
        ctx.moveTo(hx + r * 0.5, hy - 3);
        ctx.lineTo(hx + r + (isMutant ? 8 : 5), hy - 5);
        ctx.moveTo(hx + r * 0.6, hy);
        ctx.lineTo(hx + r + (isMutant ? 10 : 6), hy);
        ctx.moveTo(hx + r * 0.5, hy + 3);
        ctx.lineTo(hx + r + (isMutant ? 8 : 5), hy + 5);
        ctx.stroke();
      };
      drawClaw(19 + stride * 0.35 + swing * 0.5, -13 + swing * 0.2, isMutant ? 6.2 : 3.8);
      drawClaw(rightArmLen + swing, 10 - swing * 0.4, isMutant ? 7 : 4.1);
    } else {
      ctx.fillStyle = opts.skinColor;
      this.setCartoonStroke(ctx, 2.4);
      ctx.beginPath();
      ctx.arc(rightArmLen + swing, 11 - swing * 0.4, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (opts.heldItemId) {
      this.drawHeldWeapon(ctx, opts.heldItemId, rightArmLen + swing, 11 - swing * 0.4);
    }

    // Proportional serious PEGI 12/16 head shape (10.5px human/zombie, 12px mutant — zero baby/chibi shine!)
    ctx.fillStyle = opts.hitFlash > 0 ? '#FFFFFF' : opts.skinColor;
    this.setCartoonStroke(ctx, 3.2);
    ctx.beginPath();
    if (isMutant) {
      ctx.ellipse(2, 0, 12.6, 11.8, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(2, 0, 10.5, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    if (isZombie && opts.hitFlash <= 0) {
      // Dark bruised shading + cracked skull wound + dried gore across cheek/jaw
      ctx.fillStyle = 'rgba(12, 8, 16, 0.4)';
      ctx.beginPath();
      ctx.arc(2, 0, isMutant ? 11.4 : 9.6, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
      ctx.strokeStyle = '#3B0A0A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-4, -3.5);
      ctx.lineTo(0, -1);
      ctx.lineTo(-2, 4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(127, 29, 29, 0.72)';
      ctx.beginPath();
      ctx.ellipse(7.5, 1.5, 3.2, 4.6, 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Grounded gritty shading across back of skull (NO white bubble gloss!)
      ctx.fillStyle = 'rgba(20, 15, 26, 0.2)';
      ctx.beginPath();
      ctx.arc(2, 0, 9.6, Math.PI * 0.42, Math.PI * 1.52);
      ctx.fill();
    }

    const ex = isMutant ? 7.8 : 6.4;
    if (isZombie) {
      // Deep sunken black eye sockets (genuinely haunting!)
      ctx.fillStyle = '#09060A';
      ctx.beginPath();
      ctx.ellipse(ex, -4.1, 3.6, 3.4, -0.15, 0, Math.PI * 2);
      ctx.ellipse(ex, 4.1, 3.6, 3.4, 0.15, 0, Math.PI * 2);
      ctx.fill();

      if (opts.faceVariant === 'hollow') {
        ctx.fillStyle = isMutant ? '#EF4444' : '#FCA5A5';
        ctx.beginPath();
        ctx.arc(ex + 1.0, -4.0, 1.15, 0, Math.PI * 2);
        ctx.arc(ex + 1.0, 4.0, 1.15, 0, Math.PI * 2);
        ctx.fill();
      } else if (opts.faceVariant === 'snarl') {
        ctx.fillStyle = '#FEE2E2';
        ctx.beginPath();
        ctx.arc(ex + 0.5, -4.1, 2.2, 0, Math.PI * 2);
        ctx.arc(ex + 0.5, 4.1, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(ex + 1.2, -4.1, 1.2, 0, Math.PI * 2);
        ctx.arc(ex + 1.2, 4.1, 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.arc(ex + 0.4, -4.1, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(ex + 1.2, 4.1, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gaping bloody mouth with crooked jagged teeth
      ctx.fillStyle = '#2A0406';
      ctx.beginPath();
      ctx.ellipse(ex + 3.4, 0, 2.2, opts.faceVariant === 'snarl' ? 4.4 : 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E7E5E4';
      ctx.fillRect(ex + 2.4, -2.5, 1.3, 1.6);
      ctx.fillRect(ex + 2.4, 0.9, 1.3, 1.6);
      if (isMutant) {
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(ex + 4.9, 1.2, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Sharp gaunt brow ridge
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex - 2.0, -7.2);
      ctx.lineTo(ex + 2.6, -5.2);
      ctx.moveTo(ex - 2.0, 7.2);
      ctx.lineTo(ex + 2.6, 5.2);
      ctx.stroke();
    } else {
      // Serious tired human survivor eyes (smaller, realistic, never cutesy/chibi!)
      ctx.fillStyle = '#E5E7EB';
      this.setCartoonStroke(ctx, 1.7);
      ctx.beginPath();
      ctx.ellipse(ex, -3.7, 2.4, 1.9, 0, 0, Math.PI * 2);
      ctx.ellipse(ex, 3.7, 2.4, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.beginPath();
      if (opts.expression === 'scared') {
        ctx.arc(ex + 0.9, -3.7, 1.0, 0, Math.PI * 2);
        ctx.arc(ex + 0.9, 3.7, 1.0, 0, Math.PI * 2);
      } else {
        ctx.arc(ex + 1.0, -3.7, 1.35, 0, Math.PI * 2);
        ctx.arc(ex + 1.0, 3.7, 1.35, 0, Math.PI * 2);
      }
      ctx.fill();

      // Serious brow ridge / fatigue lines
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      if (opts.expression === 'angry') {
        ctx.moveTo(ex - 1.8, -6.8);
        ctx.lineTo(ex + 2.4, -5.0);
        ctx.moveTo(ex - 1.8, 6.8);
        ctx.lineTo(ex + 2.4, 5.0);
      } else if (opts.expression === 'tired') {
        ctx.moveTo(ex - 1.2, -5.8);
        ctx.lineTo(ex + 2.0, -6.6);
        ctx.moveTo(ex - 1.2, 5.8);
        ctx.lineTo(ex + 2.0, 6.6);
      } else if (opts.expression === 'scared') {
        ctx.moveTo(ex - 1.6, -6.2);
        ctx.lineTo(ex + 1.6, -7.4);
        ctx.moveTo(ex - 1.6, 6.2);
        ctx.lineTo(ex + 1.6, 7.4);
      } else {
        ctx.moveTo(ex - 1.4, -6.2);
        ctx.lineTo(ex + 2.2, -5.6);
        ctx.moveTo(ex - 1.4, 6.2);
        ctx.lineTo(ex + 2.2, 5.6);
      }
      ctx.stroke();
    }

    if (opts.headAccessory && opts.headAccessory !== 'backpack' && opts.headAccessory !== 'mutant') {
      this.setCartoonStroke(ctx, 2.5);
      if (opts.headAccessory === 'cap_police') {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(1, 0, 10.2, Math.PI * 0.45, Math.PI * 1.55);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(5, -6, 5, 12);
        ctx.strokeRect(5, -6, 5, 12);
        ctx.fillStyle = '#CA8A04';
        ctx.beginPath();
        ctx.arc(2.5, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (opts.headAccessory === 'helmet_fire') {
        ctx.fillStyle = '#991B1B';
        ctx.beginPath();
        ctx.arc(0, 0, 11.0, Math.PI * 0.4, Math.PI * 1.6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#A16207';
        ctx.fillRect(-8, -3, 7, 6);
        ctx.strokeRect(-8, -3, 7, 6);
      } else if (opts.headAccessory === 'helmet_military') {
        ctx.fillStyle = '#2A3320';
        ctx.beginPath();
        ctx.arc(1, 0, 10.8, Math.PI * 0.35, Math.PI * 1.65);
        ctx.fill();
        ctx.stroke();
      } else if (opts.headAccessory === 'hardhat') {
        ctx.fillStyle = '#A16207';
        ctx.beginPath();
        ctx.arc(1, 0, 10.8, Math.PI * 0.38, Math.PI * 1.62);
        ctx.fill();
        ctx.stroke();
      } else if (opts.headAccessory === 'cap_chef') {
        ctx.fillStyle = '#9CA3AF';
        this.roundRect(ctx, -6, -8, 10, 16, 4);
        ctx.fill();
        ctx.stroke();
      } else if (opts.headAccessory === 'medic_head') {
        ctx.fillStyle = '#CBD5E1';
        this.roundRect(ctx, -8, -7, 9, 14, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7F1D1D';
        ctx.fillRect(-5.5, -1.6, 5, 3.2);
        ctx.fillRect(-4.5, -3.2, 2.5, 6.4);
      }
    } else if (!opts.headAccessory && opts.hairStyle && opts.hairStyle !== 'bald') {
      this.setCartoonStroke(ctx, 2.2);
      ctx.fillStyle = opts.hairColor ?? '#1E293B';
      if (opts.hairStyle === 'short') {
        ctx.beginPath();
        ctx.arc(0, 0, 9.8, Math.PI * 0.55, Math.PI * 1.45);
        ctx.fill();
        ctx.stroke();
      } else if (opts.hairStyle === 'long') {
        this.roundRect(ctx, -12, -10.5, 11, 21, 5);
        ctx.fill();
        ctx.stroke();
      } else if (opts.hairStyle === 'cap') {
        ctx.beginPath();
        ctx.arc(0, 0, 9.6, Math.PI * 0.45, Math.PI * 1.55);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(4, -5, 5, 10);
        ctx.strokeRect(4, -5, 5, 10);
      }
    }

    ctx.restore();
  }

  private drawHeldWeapon(ctx: CanvasRenderingContext2D, itemId: string, hx: number, hy: number): void {
    ctx.save();
    ctx.translate(hx, hy);
    this.setCartoonStroke(ctx, 2.6);
    if (itemId === 'phone') {
      ctx.fillStyle = '#1E293B';
      this.roundRect(ctx, 0, -6, 10, 13, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(2, -4, 6, 8);
    } else if (itemId === 'flashlight') {
      ctx.fillStyle = '#F59E0B';
      this.roundRect(ctx, 0, -3.5, 16, 7, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(12, -3, 4, 6);
    } else if (itemId === 'pocket_knife' || itemId === 'swiss_knife' || itemId === 'utility_knife') {
      ctx.fillStyle = itemId === 'swiss_knife' ? '#DC2626' : '#E2E8F0';
      this.roundRect(ctx, 0, -2.5, 16, 5, 2);
      ctx.fill();
      ctx.stroke();
    } else if (itemId === 'axe' || itemId === 'reinforced_axe' || itemId === 'pickaxe') {
      ctx.fillStyle = '#78350F';
      this.roundRect(ctx, -2, -2.5, 22, 5, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = itemId === 'reinforced_axe' ? '#FBBF24' : '#CBD5E1';
      this.roundRect(ctx, 14, -9, 9, 13, 3);
      ctx.fill();
      ctx.stroke();
    } else if (itemId === 'shovel' || itemId === 'hand_saw' || itemId === 'hacksaw') {
      ctx.fillStyle = '#92400E';
      this.roundRect(ctx, -2, -2.5, 20, 5, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94A3B8';
      this.roundRect(ctx, 16, -6, 8, 12, 2);
      ctx.fill();
      ctx.stroke();
    } else if (itemId === 'spiked_bat' || itemId === 'crowbar' || itemId === 'hammer' || itemId === 'wrench') {
      ctx.fillStyle = itemId === 'crowbar' ? '#B91C1C' : itemId === 'wrench' ? '#64748B' : '#A16207';
      this.roundRect(ctx, -2, -3.5, 22, 7, 3);
      ctx.fill();
      ctx.stroke();
    } else if (itemId === 'pistol' || itemId === 'rifle') {
      ctx.fillStyle = '#3F3F46';
      this.roundRect(ctx, 0, -3.5, itemId === 'rifle' ? 28 : 18, 7, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(4, -2, 8, 1.5);
    } else if (itemId === 'crossbow') {
      ctx.fillStyle = '#78350F';
      this.roundRect(ctx, -2, -3, 22, 6, 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(16, 0, 12, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    } else if (itemId === 'lighter' || itemId === 'matches' || itemId === 'molotov') {
      ctx.fillStyle = '#EA580C';
      this.roundRect(ctx, 0, -4, 9, 8, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerState): void {
    const activeSlot = p.hotbar[p.selectedHotbar];
    const attackSwing = p.attackTimer > 0 ? 1 - p.attackTimer / p.attackDuration : 0;
    const expr = p.attackTimer > 0 ? 'angry' : p.expression;

    ctx.save();
    ctx.translate(p.x + Math.cos(p.angle) * 32, p.y + Math.sin(p.angle) * 32);
    ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(214, 211, 209, 0.72)';
    this.setCartoonStroke(ctx, 2.0);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-3, -4);
    ctx.lineTo(-3, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    this.drawCartoonCharacter(ctx, {
      x: p.x,
      y: p.y,
      angle: p.angle,
      walkPhase: p.walkPhase,
      attackSwing,
      scale: 1.15,
      skinColor: '#C9A286',
      shirtColor: '#3F4A42',
      headAccessory: p.hasBackpack ? 'backpack' : undefined,
      expression: expr,
      hitFlash: p.hitFlash,
      heldItemId: activeSlot?.itemId,
    });
  }

  private drawSurvivor(ctx: CanvasRenderingContext2D, s: Survivor): void {
    this.drawCartoonCharacter(ctx, {
      x: s.x,
      y: s.y,
      angle: s.angle,
      walkPhase: s.walkPhase,
      attackSwing: s.swingTimer && s.swingTimer > 0 ? 0.65 : s.attackCooldown > 0.6 ? 0.5 : 0,
      scale: 0.96,
      skinColor: '#C4A087',
      shirtColor: s.shirtColor,
      expression: s.scared ? 'scared' : 'tired',
      hitFlash: 0,
      heldItemId:
        s.recruited && s.role === 'Centinela'
          ? 'crossbow'
          : s.recruited && s.role === 'Recolector'
            ? 'axe'
            : s.recruited && s.role === 'Constructor'
              ? 'hammer'
              : undefined,
    });

    if (s.carryingWood) {
      ctx.save();
      this.setCartoonStroke(ctx, 2.2);
      ctx.fillStyle = '#57361E';
      this.roundRect(ctx, s.x - 9, s.y + 10, 18, 7, 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const orderTag = s.recruited
      ? ` [${s.aiOrder === 'follow' ? 'Seguir' : s.aiOrder === 'work' ? 'Trabajo' : s.aiOrder === 'attack' ? 'Cazar' : 'Base'}]`
      : '';
    const label = s.recruited
      ? `${s.name} · ${s.role}${orderTag}`
      : s.replyTimer && s.replyTimer > 0
        ? `¡AQUÍ! ${s.name}`
        : `${s.name} (${s.statusBubble})`;
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = INK;
    ctx.strokeText(label, s.x, s.y - 25);
    ctx.fillStyle = s.recruited ? '#7FB38A' : '#D6D3D1';
    ctx.fillText(label, s.x, s.y - 25);
    ctx.restore();
  }

  private drawZombie(ctx: CanvasRenderingContext2D, z: Zombie): void {
    ctx.save();
    if (z.state === 'ko') {
      ctx.globalAlpha = Math.max(0, z.koTimer / 0.35);
    }

    // Subtle dried dark blood drag trail / splatter smear beneath infected bodies
    ctx.fillStyle = z.kind === 'mutant' ? 'rgba(69, 10, 12, 0.48)' : 'rgba(58, 12, 14, 0.32)';
    ctx.beginPath();
    ctx.ellipse(
      z.x - Math.cos(z.angle) * 14,
      z.y - Math.sin(z.angle) * 14,
      z.kind === 'mutant' ? 22 : 14,
      z.kind === 'mutant' ? 12 : 7.5,
      z.angle,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Subtle spasmodic tremor when alerted, chasing, or smashing doors
    const twitchAmt = z.state === 'chase' || z.state === 'bashing' || z.state === 'windup' ? 1.8 : 0.45;
    const tx = Math.sin(z.walkPhase * 13 + z.homeX) * twitchAmt;
    const ty = Math.cos(z.walkPhase * 17 + z.homeY) * twitchAmt;

    if (z.state === 'windup') {
      ctx.strokeStyle = z.kind === 'mutant' ? '#991B1B' : '#7F1D1D';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (z.kind === 'mutant') {
      ctx.fillStyle = 'rgba(84, 14, 18, 0.38)';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius + 12, 0, Math.PI * 2);
      ctx.fill();
    }

    let shirt = z.shirtColor;
    let skin = z.skinColor;
    let accessory: 'cap_police' | 'helmet_fire' | 'helmet_military' | 'cap_chef' | 'hardhat' | 'medic_head' | 'mutant' | undefined;
    let scale = 1;

    if (z.kind === 'mutant') {
      shirt = '#291519';
      skin = '#94908A';
      accessory = 'mutant';
      scale = 1.44;
    } else if (z.kind === 'worker') {
      skin = '#6B726D';
      switch (z.profession) {
        case 'police':
          shirt = '#1A2438';
          accessory = 'cap_police';
          break;
        case 'firefighter':
          shirt = '#4C1A1A';
          accessory = 'helmet_fire';
          break;
        case 'military':
          shirt = '#252E1E';
          accessory = 'helmet_military';
          break;
        case 'medic':
          shirt = '#9CA3AF';
          accessory = 'medic_head';
          break;
        case 'chef':
          shirt = '#94A3B8';
          accessory = 'cap_chef';
          break;
        case 'mason':
          shirt = '#5C3A21';
          accessory = 'hardhat';
          break;
      }
    }

    const bashSwing = z.state === 'bashing' ? 0.5 + Math.sin(z.walkPhase * 4.5) * 0.45 : 0;
    this.drawCartoonCharacter(ctx, {
      x: z.x + tx,
      y: z.y + ty,
      angle: z.angle,
      walkPhase: z.walkPhase,
      attackSwing: z.state === 'windup' ? 0.35 : z.state === 'recover' ? 0.8 : bashSwing,
      scale,
      skinColor: skin,
      shirtColor: shirt,
      headAccessory: accessory,
      hairStyle: z.kind === 'basic' ? z.hairStyle : undefined,
      hairColor: z.hairColor,
      faceVariant: z.faceVariant,
      expression: 'zombie',
      hitFlash: z.hitFlash,
    });

    if (z.state !== 'ko' && (z.state === 'chase' || z.state === 'alert' || z.state === 'investigating' || z.state === 'bashing')) {
      const symbol = z.state === 'chase' || z.state === 'bashing' ? '!' : '?';
      const color =
        z.state === 'chase' ? '#DC2626' : z.state === 'bashing' ? '#EA580C' : z.state === 'alert' ? '#CA8A04' : '#94A3B8';
      const sy = z.y - z.radius - (z.hp < z.maxHp ? 24 : 16);
      ctx.font = '900 15px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = INK;
      ctx.strokeText(symbol, z.x, sy);
      ctx.fillStyle = color;
      ctx.fillText(symbol, z.x, sy);
    }

    if (z.hp < z.maxHp && z.state !== 'ko') {
      const bw = z.kind === 'mutant' ? 42 : 30;
      const ratio = Math.max(0, z.hp / z.maxHp);
      ctx.fillStyle = INK;
      ctx.fillRect(z.x - bw * 0.5 - 1, z.y - z.radius - 14, bw + 2, 7);
      ctx.fillStyle = z.kind === 'mutant' ? '#B91C1C' : '#DC2626';
      ctx.fillRect(z.x - bw * 0.5, z.y - z.radius - 13, bw * ratio, 5);
    }

    ctx.restore();
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

export function drawMinimap(
  canvas: HTMLCanvasElement,
  zones: MicroZoneState[],
  fogGrid: Uint8Array,
  playerX: number,
  playerY: number,
  baseX: number,
  baseY: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0e0b0f';
  ctx.fillRect(0, 0, w, h);

  const cellW = w / 4;
  const cellH = h / 4;
  for (const z of zones) {
    if (!z.discovered) continue;
    const cx = z.col * cellW;
    const cy = z.row * cellH;
    ctx.fillStyle = z.cleared ? 'rgba(64, 118, 80, 0.55)' : 'rgba(138, 36, 40, 0.48)';
    ctx.fillRect(cx + 1, cy + 1, cellW - 2, cellH - 2);
    if (z.blacksmithDiscovered) {
      ctx.fillStyle = '#D97706';
      const sx = (z.smithyX / WORLD_SIZE) * w;
      const sy = (z.smithyY / WORLD_SIZE) * h;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  }

  const fogW = w / FOG_GRID_SIZE;
  const fogH = h / FOG_GRID_SIZE;
  ctx.fillStyle = '#09070a';
  for (let r = 0; r < FOG_GRID_SIZE; r++) {
    for (let c = 0; c < FOG_GRID_SIZE; c++) {
      if (fogGrid[r * FOG_GRID_SIZE + c] === 0) {
        ctx.fillRect(c * fogW, r * fogH, fogW + 0.5, fogH + 0.5);
      }
    }
  }

  ctx.strokeStyle = 'rgba(214, 211, 209, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cellW, 0);
    ctx.lineTo(i * cellW, h);
    ctx.moveTo(0, i * cellH);
    ctx.lineTo(w, i * cellH);
    ctx.stroke();
  }

  const bx = (baseX / WORLD_SIZE) * w;
  const by = (baseY / WORLD_SIZE) * h;
  ctx.fillStyle = '#60A5FA';
  ctx.beginPath();
  ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
  ctx.fill();

  const px = (playerX / WORLD_SIZE) * w;
  const py = (playerY / WORLD_SIZE) * h;
  ctx.fillStyle = '#F5F5F4';
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
