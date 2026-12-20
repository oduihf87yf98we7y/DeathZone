export type CameraMode = 'third' | 'first';

/** World conversion: 100 2D px = 4.0 meters in Three.js */
export const SCALE = 0.04;

export const WALL_HEIGHT = 3.4;
export const DOOR_HEIGHT = 2.38;
export const WINDOW_SILL = 1.05;
export const WINDOW_HEIGHT = 1.25;
export const ROOF_THICKNESS = 0.28;
export const PLAYER_EYE_HEIGHT = 1.62;

/** Streamed/visible radius around camera in 3D meters for crisp FPS across all 16 zones */
export const ACTIVE_RADIUS_M = 78;
export const SHADOW_FRUSTUM_M = 34;

export function toWx(x2d: number): number {
  return x2d * SCALE;
}

export function toWz(y2d: number): number {
  return y2d * SCALE;
}

export function to2dx(wx: number): number {
  return wx / SCALE;
}

export function to2dy(wz: number): number {
  return wz / SCALE;
}

export function hashRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
