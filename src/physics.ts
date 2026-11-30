import type { KickStyle, ShuttlecockDef, Vec3 } from './types';
import { rand, v3, type Rng } from './vec';

/**
 * 毽子物理状态。
 * axis 是毽底朝向的单位轴（从羽毛尖指向毽底），
 * 毽子在空中会自动把 axis 对齐到速度方向，即“毽底朝前”。
 */
export interface ShuttleState {
  pos: Vec3;
  vel: Vec3;
  /** 毽底朝向轴（单位向量） */
  axis: Vec3;
  /** 翻滚角速度（rad/s），踢到羽毛或刚踢出时很大 */
  tumble: number;
  /** 本轮到达过的最大高度 */
  maxHeight: number;
  /** 是否曾越过 3 米山门 */
  passed3m: boolean;
  /** 上一次接触是否踢在羽毛上 */
  lastHitFeather: boolean;
}

export const GRAVITY = 9.8;
/** 接触判定高度（脚/膝盖在 z≈0.75m 处触毽） */
export const CONTACT_Z = 0.78;
/** 羽毛判定长度（沿 axis 从毽底中心往后） */
export const FEATHER_LEN = 0.22;

export function createShuttle(_def: ShuttlecockDef, pos: Vec3): ShuttleState {
  return {
    pos: { ...pos },
    vel: { x: 0, y: 0, z: 0 },
    // 静止时毽底朝下：axis 指向地面
    axis: { x: 0, y: 0, z: -1 },
    tumble: 0,
    maxHeight: pos.z,
    passed3m: false,
    lastHitFeather: false,
  };
}

/** 各踢法给毽子的冲量速度（m/s），会再乘踢毽人 power */
const KICK_IMPULSE: Record<KickStyle, Vec3> = {
  // 盘踢：脚内侧上盘，高而柔
  pan: { x: 0, y: 0, z: 8.2 },
  // 磕踢：膝盖上顶，最猛
  ke: { x: 0, y: 0, z: 9.6 },
  // 拐踢：脚外侧后拐，平而偏
  guai: { x: 0, y: 0, z: 6.4 },
};

export interface KickResult {
  hitFeather: boolean;
  /** 踢出瞬间的速度 */
  outVel: Vec3;
}

/**
 * 一次踢毽接触。
 * @param footPos 脚的水平位置与高度
 * @param dir     想传去的水平方向（围圈下家方向），单位向量
 * @param power   踢毽人力度修正
 */
export function applyKick(
  s: ShuttleState,
  def: ShuttlecockDef,
  style: KickStyle,
  footPos: Vec3,
  dir: { x: number; y: number },
  power: number,
  rng: Rng,
): KickResult {
  // 接触点与毽底中心的水平偏移，用来判断踢在毽底还是羽毛上
  const dx = s.pos.x - footPos.x;
  const dy = s.pos.y - footPos.y;
  const off = Math.hypot(dx, dy);

  // 羽毛张得越开的毽子越容易被踢毛；axis 越歪（没翻正）也越容易踢毛
  const upright = Math.max(0, -s.axis.z); // 1 = 毽底端正朝下
  const featherChance =
    off > def.featherSpan * 0.55 ? 0.55 + (1 - upright) * 0.3 : 0.04 + (1 - upright) * 0.22;
  const hitFeather = rng() < featherChance;

  const base = KICK_IMPULSE[style];
  const jitter = () => rand(rng, -0.25, 0.25);

  if (hitFeather) {
    // 踢到羽毛：没有顺着踢的冲量，毽子歪着斜飞，翻滚大、高度低、横向窜得快
    const side = v3.norm({ x: dx + jitter() * 0.4, y: dy + jitter() * 0.4, z: 0 });
    s.vel = {
      x: side.x * rand(rng, 3.2, 4.6) + jitter(),
      y: side.y * rand(rng, 3.2, 4.6) + jitter(),
      z: rand(rng, 2.2, 3.6),
    };
    s.axis = v3.norm(v3.add(s.axis, v3.scale(side, 1.6)));
    s.tumble = rand(rng, 14, 22);
    s.lastHitFeather = true;
  } else {
    // 踢正毽底：沿踢法给冲量，水平分量指向下家
    const horiz =
      style === 'guai' ? rand(rng, 3.0, 3.9) : style === 'ke' ? rand(rng, 1.4, 2.1) : rand(rng, 1.8, 2.5);
    s.vel = {
      x: dir.x * horiz * power + jitter(),
      y: dir.y * horiz * power + jitter(),
      z: base.z * power + jitter(),
    };
    // 刚踢出去时毽子是“倒着”的（毽底朝踢的方向上方），随后靠风阻翻正
    s.axis = v3.norm(v3.add(v3.scale(s.vel, 1), { x: 0, y: 0, z: 0.6 }));
    s.tumble = style === 'guai' ? rand(rng, 5, 8) : rand(rng, 2.5, 4.5);
    s.lastHitFeather = false;
  }
  s.pos.z = Math.max(s.pos.z, CONTACT_Z);
  return { hitFeather, outVel: { ...s.vel } };
}

/**
 * 推进一个物理步长。内部拆成固定小步，保证二次风阻在高速时也稳定。
 * @returns 本步内是否落地（z 穿过 0）
 */
export function step(s: ShuttleState, def: ShuttlecockDef, dt: number): boolean {
  const SUB = 4;
  const h = dt / SUB;
  let landed = false;

  for (let i = 0; i < SUB; i++) {
    // 二次风阻：a_drag = -(k/m)·|v|·v，速度越快阻力越大
    const speed = v3.len(s.vel);
    const k = def.drag / def.mass;
    const ax = -k * speed * s.vel.x;
    const ay = -k * speed * s.vel.y;
    const az = -GRAVITY - k * speed * s.vel.z;

    // 半隐式欧拉
    s.vel.x += ax * h;
    s.vel.y += ay * h;
    s.vel.z += az * h;
    s.pos.x += s.vel.x * h;
    s.pos.y += s.vel.y * h;
    s.pos.z += s.vel.z * h;

    if (s.pos.z <= 0) {
      s.pos.z = 0;
      s.vel = { x: 0, y: 0, z: 0 };
      s.tumble = 0;
      landed = true;
    }

    // 翻滚：绕随机水平轴快速自转，同时整体朝速度方向翻正
    if (s.tumble > 0.01 && !landed) {
      const spinAxis = v3.norm({ x: -s.axis.y, y: s.axis.x, z: 0 });
      s.axis = v3.rotateAround(s.axis, spinAxis, s.tumble * h);
      s.tumble *= Math.exp(-2.2 * h); // 翻滚自身受空气阻尼衰减
    }
    const sp2 = v3.len(s.vel);
    if (sp2 > 0.4 && !landed) {
      // 速度越快对齐力矩越强：高速时“自己翻过来”，慢下来后保持姿态
      const target = v3.norm(s.vel);
      const rate = def.align * Math.min(1, sp2 / 3);
      s.axis = v3.slerpToward(s.axis, target, rate, h);
    } else if (!landed) {
      // 几乎静止悬停时毽底缓缓转回朝下
      s.axis = v3.slerpToward(s.axis, { x: 0, y: 0, z: -1 }, def.align * 0.4, h);
    }

    if (s.pos.z > s.maxHeight) s.maxHeight = s.pos.z;
    if (s.maxHeight > 3) s.passed3m = true;
  }
  return landed;
}

/** 当前姿态下毽底中心与羽毛尖的世界坐标（渲染与踢毛判定共用） */
export function featherTip(s: ShuttleState): Vec3 {
  return v3.add(s.pos, v3.scale(s.axis, -FEATHER_LEN));
}

/**
 * 预测落点：复制状态向前模拟到 z=0，返回水平位置与耗时。
 * 电脑踢毽人靠它决定往哪跑、谁来接。
 */
export function predictLanding(s: ShuttleState, def: ShuttlecockDef): {
  x: number;
  y: number;
  t: number;
} {
  const sim: ShuttleState = {
    pos: { ...s.pos },
    vel: { ...s.vel },
    axis: { ...s.axis },
    tumble: s.tumble,
    maxHeight: s.maxHeight,
    passed3m: s.passed3m,
    lastHitFeather: s.lastHitFeather,
  };
  const h = 1 / 120;
  let t = 0;
  for (let i = 0; i < 120 * 12; i++) {
    const landed = step(sim, def, h);
    t += h;
    if (landed) break;
  }
  return { x: sim.pos.x, y: sim.pos.y, t };
}

/** 无空气阻力小球的理论上升高度，用于和毽子对比 */
export function ballMaxHeight(upSpeed: number): number {
  return (upSpeed * upSpeed) / (2 * GRAVITY);
}

/**
 * 毽子竖直上踢的实际高度（数值积分）。
 * 同样的初速度、同样的质量，风阻让它明显比小球矮。
 */
export function shuttleMaxHeight(def: ShuttlecockDef, upSpeed: number): number {
  const s = createShuttle(def, { x: 0, y: 0, z: 0 });
  s.vel.z = upSpeed;
  let h = 0;
  const dt = 1 / 240;
  for (let i = 0; i < 240 * 8; i++) {
    step(s, def, dt);
    h = Math.max(h, s.pos.z);
    if (s.vel.z <= 0 && i > 4) break;
  }
  return h;
}

/** 终端下落速度（解析值）：mg = k·v² → v = sqrt(mg/k) */
export function terminalSpeed(def: ShuttlecockDef): number {
  return Math.sqrt((GRAVITY * def.mass) / def.drag);
}
