export type CameraMode = 'third' | 'first';

/** World conversion: 100 2D px = 4.0 meters in Three.js */
export const SCALE = 0.04;

/** Modular urban grid metrics (meters) */
export const BLOCK_SIZE_M = 48;
export const ROAD_WIDTH_M = 12;
export const SIDEWALK_WIDTH_M = 3;

/** Strict anti-Z-fighting elevation hierarchy (meters) */
export const Y_GROUND = 0.0;
export const Y_ROAD = 0.03;
export const Y_LANE_MARK = 0.045;
export const Y_SIDEWALK = 0.15;
export const Y_FLOOR = 0.18;
export const Y_DECAL = 0.2;

/** Multi-floor architecture metrics (meters) */
export const FLOOR_HEIGHT = 3.4;
export const WALL_HEIGHT = 3.4;
export const WALL_THICKNESS = 0.25;
export const SLAB_THICKNESS = 0.22;
export const DOOR_HEIGHT = 2.38;
export const WINDOW_SILL = 1.05;
export const WINDOW_HEIGHT = 1.25;
export const ROOF_THICKNESS = 0.28;

/** First-person eye heights (meters) */
export const PLAYER_EYE_STAND = 1.65;
export const PLAYER_EYE_CROUCH = 0.85;
export const PLAYER_EYE_HEIGHT = PLAYER_EYE_STAND;
export const FP_PITCH_LIMIT = 1.45; // [-1.45, +1.45] rad (~±83°)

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
