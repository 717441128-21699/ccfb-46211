import type { Vec3 } from './types';

export const v3 = {
  add: (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
  sub: (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  scale: (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s }),
  dot: (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a: Vec3, b: Vec3): Vec3 => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }),
  len: (a: Vec3): number => Math.hypot(a.x, a.y, a.z),
  dist: (a: Vec3, b: Vec3): number => v3.len(v3.sub(a, b)),
  norm(a: Vec3): Vec3 {
    const l = v3.len(a);
    return l > 1e-9 ? v3.scale(a, 1 / l) : { x: 0, y: 0, z: 0 };
  },
  /** 绕任意单位轴旋转（罗德里格斯公式） */
  rotateAround(a: Vec3, axis: Vec3, angle: number): Vec3 {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return v3.add(
      v3.add(v3.scale(a, c), v3.scale(v3.cross(axis, a), s)),
      v3.scale(axis, v3.dot(axis, a) * (1 - c)),
    );
  },
  /** 把 a 朝 target 做指数趋近的球面插值，rate 越大对齐越快 */
  slerpToward(a: Vec3, target: Vec3, rate: number, dt: number): Vec3 {
    const f = 1 - Math.exp(-rate * dt);
    const dot = Math.max(-1, Math.min(1, v3.dot(a, target)));
    if (dot > 0.99999) return { ...target };
    const theta = Math.acos(dot);
    const sinT = Math.sin(theta);
    const c0 = Math.sin((1 - f) * theta) / sinT;
    const c1 = Math.sin(f * theta) / sinT;
    return v3.norm(v3.add(v3.scale(a, c0), v3.scale(target, c1)));
  },
  clone: (a: Vec3): Vec3 => ({ ...a }),
};

/** 可注入的随机源（默认 Math.random） */
export type Rng = () => number;
export const defaultRng: Rng = Math.random;

export function rand(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}
