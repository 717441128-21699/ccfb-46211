/* 无头冒烟测试：不依赖 Pixi，直接验证题目要求的物理与 AI 行为 */
import { SHUTTLECOCKS, PLAYERS } from '../src/data';
import {
  applyKick,
  ballMaxHeight,
  createShuttle,
  predictLanding,
  shuttleMaxHeight,
  step,
  terminalSpeed,
  type ShuttleState,
} from '../src/physics';
import { selectClaimant, steer, type Landing } from '../src/ai';
import type { CirclePlayer, KickStyle } from '../src/types';

let failures = 0;
function check(name: string, cond: boolean, detail = ''): void {
  if (cond) {
    console.log(`  ✓ ${name} ${detail}`);
  } else {
    failures++;
    console.error(`  ✗ ${name} ${detail}`);
  }
}

// 可复现的伪随机（线性同余）
function makeRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function makePlayers(): CirclePlayer[] {
  const slots = [Math.PI / 2, Math.PI, Math.PI * 1.5, 0];
  const R = 3.4;
  return PLAYERS.map((def, i) => ({
    def,
    isHuman: i === 0,
    slot: slots[i],
    pos: { x: Math.cos(slots[i]) * R, y: Math.sin(slots[i]) * R },
    animKick: null,
    animTime: 0,
  }));
}

const dt = 1 / 60;

console.log('1) 自动翻身：无论初始姿态，飞行中都翻成毽底朝前（axis 对齐速度方向）');
{
  const def = SHUTTLECOCKS[0];
  const s = createShuttle(def, { x: 0, y: 0, z: 2 });
  // 故意让毽底朝上、横着乱转
  s.axis = { x: 1, y: 0, z: 0.7 };
  s.vel = { x: 1.5, y: 0.6, z: 6 };
  s.tumble = 12;
  let maxAlign = 0;
  for (let i = 0; i < 180; i++) {
    step(s, def, dt);
    const sp = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
    if (sp > 1) {
      const tn = { x: s.vel.x / sp, y: s.vel.y / sp, z: s.vel.z / sp };
      const dot = tn.x * s.axis.x + tn.y * s.axis.y + tn.z * s.axis.z;
      maxAlign = Math.max(maxAlign, dot);
    }
  }
  check('飞行过程中 axis 与速度方向高度对齐', maxAlign > 0.9, `最佳对齐点积=${maxAlign.toFixed(3)}`);

  // 下落时毽底朝下
  const s2 = createShuttle(def, { x: 0, y: 0, z: 4 });
  for (let i = 0; i < 240; i++) step(s2, def, dt);
  check('自由下落稳定后毽底朝下（axis.z < -0.9）', s2.axis.z < -0.9, `axis.z=${s2.axis.z.toFixed(3)}`);
}

console.log('2) 终端速度：下落速度到上限后不再增大');
{
  for (const def of SHUTTLECOCKS) {
    const s = createShuttle(def, { x: 0, y: 0, z: 60 });
    const analytic = terminalSpeed(def);
    const samples: number[] = [];
    let maxDown = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const landed = step(s, def, dt);
      const down = -s.vel.z;
      if (i > 30 && !landed) {
        samples.push(down);
        maxDown = Math.max(maxDown, down);
      }
      if (landed) break;
    }
    // 落地前最后 0.5 秒的速度波动极小 = 已稳定在终端速度
    const tail = samples.slice(-30);
    const spread = Math.max(...tail) - Math.min(...tail);
    check(
      `${def.name} 下落收敛到终端速度且不再增大`,
      spread < 0.15 && Math.abs(maxDown - analytic) < 0.3,
      `数值=${maxDown.toFixed(2)} 解析=${analytic.toFixed(2)} m/s，末段波动=${spread.toFixed(3)}`,
    );
  }
}

console.log('3) 同样的力上踢，毽子高度明显低于同重量小球');
{
  const up = 8.2; // 盘踢竖直冲量
  const ballH = ballMaxHeight(up);
  for (const def of SHUTTLECOCKS) {
    const h = shuttleMaxHeight(def, up);
    check(
      `${def.name} 上踢高度显著低于真空小球`,
      h < ballH * 0.72,
      `毽子=${h.toFixed(2)}m vs 小球=${ballH.toFixed(2)}m（${((h / ballH) * 100).toFixed(0)}%）`,
    );
  }
}

console.log('4) 踢到羽毛时歪着飞：水平偏移大、竖直高度低、翻滚强');
{
  const def = SHUTTLECOCKS[3]; // 雀翎软毽，羽毛张得最大
  const rng = makeRng(7);
  let featherCount = 0;
  let skewMax = 0;
  let lowMax = Infinity;
  for (let trial = 0; trial < 40; trial++) {
    const s = createShuttle(def, { x: 0.2, y: 0.15, z: 0.8 });
    s.axis = { x: 0.4, y: 0.2, z: -0.89 };
    const r = applyKick(
      s,
      def,
      'pan',
      { x: 0, y: 0, z: 0.78 },
      { x: 0, y: 1 },
      1,
      rng,
    );
    if (r.hitFeather) {
      featherCount++;
      skewMax = Math.max(skewMax, Math.hypot(s.vel.x, s.vel.y));
      lowMax = Math.min(lowMax, s.vel.z);
      check('踢毛后翻滚角速度很大（trial 首次命中）', s.tumble > 10, `tumble=${s.tumble.toFixed(1)}`);
      break;
    }
  }
  check('多试几次能复现踢毛判定', featherCount > 0, `命中 ${featherCount}/40`);
  if (featherCount > 0) {
    check('踢毛后斜飞（水平速度可观）', skewMax > 2, `水平速度=${skewMax.toFixed(2)}`);
    check('踢毛后上冲弱（低于正常盘踢的 8.2）', lowMax < 5, `竖直速度=${lowMax.toFixed(2)}`);
  }

  // 对照：踢正毽底时冲量顺、几乎不偏
  const rng2 = makeRng(1);
  const clean = createShuttle(def, { x: 0.02, y: 0.01, z: 0.8 });
  clean.axis = { x: 0, y: 0, z: -1 };
  const r2 = applyKick(clean, def, 'pan', { x: 0, y: 0, z: 0.78 }, { x: 0, y: 1 }, 1, rng2);
  check('踢正毽底不触发歪飞', r2.hitFeather === false && clean.vel.z > 7, `vz=${clean.vel.z.toFixed(2)}`);
}

console.log('5) AI：追落点、让给最近的人、不会两人同接');
{
  const players = makePlayers();
  const landing: Landing = { x: 2.6, y: 0.4, t: 1.5 };
  const d = selectClaimant(players, landing, null);
  const distances = players.map((p) => Math.hypot(p.pos.x - landing.x, p.pos.y - landing.y));
  const nearest = distances.indexOf(Math.min(...distances));
  check('第一次认领选离落点最近的人', d.claimant === nearest, `认领=${d.claimant} 最近=${nearest}`);

  // 现任认领人仍赶得到时不换人
  const d2 = selectClaimant(players, landing, d.claimant);
  check('赶得到就不换认领人（防止抢球）', d2.claimant === d.claimant);

  // 只有认领人在追，其他人都回圈位
  const moves = players.map((p, i) => {
    const slot = { x: Math.cos(p.slot) * 3.4, y: Math.sin(p.slot) * 3.4 };
    return steer(p, i === d2.claimant, landing, slot, dt);
  });
  const movingToLanding = moves.filter((m, i) => {
    const towardX = landing.x - players[i].pos.x;
    const towardY = landing.y - players[i].pos.y;
    return m.x * towardX + m.y * towardY > 0;
  }).length;
  check('恰好只有一个人朝落点移动', movingToLanding === 1, `人数=${movingToLanding}`);

  // 落点远到谁都赶不到：hopeless，仍指定最近的人，且只有一人动
  const far: Landing = { x: 9, y: 9, t: 0.2 };
  const d3 = selectClaimant(players, far, null);
  const farDist = players.map((p) => Math.hypot(p.pos.x - far.x, p.pos.y - far.y));
  check('谁都赶不到时标记 hopeless 并派最近的人', d3.hopeless && d3.claimant === farDist.indexOf(Math.min(...farDist)));
}

console.log('6) 端到端：模拟一整轮，落点预测与实际落地一致、轮次会正常结束');
{
  const def = SHUTTLECOCKS[0];
  const s: ShuttleState = createShuttle(def, { x: 0, y: 0, z: 2 });
  const pred = predictLanding(s, def);
  for (let i = 0; i < 60 * 10; i++) {
    const landed = step(s, def, dt);
    if (landed) break;
  }
  const err = Math.hypot(s.pos.x - pred.x, s.pos.y - pred.y);
  check('预测落点与模拟实际落点误差 < 0.15m', err < 0.15, `误差=${err.toFixed(3)}m`);
  check('毽子最终落到地面 z=0', Math.abs(s.pos.z) < 1e-6, `z=${s.pos.z.toFixed(4)}`);

  // 连续踢 30 脚不出现 NaN / 穿透地面；脚始终对准毽底中心，模拟踢正的情况
  const rng = makeRng(99);
  const s2 = createShuttle(def, { x: 0, y: 0, z: 1.2 });
  let kicks = 0;
  let grounded = false;
  for (let n = 0; n < 60 * 90 && kicks < 30; n++) {
    const landed = step(s2, def, dt);
    if (landed) {
      grounded = true;
      break;
    }
    if (s2.pos.z <= 0.85 && s2.pos.z > 0.2 && s2.vel.z < 0) {
      const styles: KickStyle[] = ['pan', 'ke', 'guai'];
      applyKick(s2, def, styles[kicks % 3], { x: s2.pos.x, y: s2.pos.y, z: 0.78 }, { x: 0, y: 1 }, 1, rng);
      kicks++;
    }
    if (!Number.isFinite(s2.pos.x + s2.pos.y + s2.pos.z)) {
      check('数值始终有限', false, '出现 NaN/Inf');
      break;
    }
  }
  check('连续 30 脚模拟稳定且毽子始终在地面之上', kicks === 30 && !grounded, `kicks=${kicks}`);
}

console.log(failures === 0 ? '\n全部通过 ✅' : `\n有 ${failures} 项失败 ❌`);
if (failures > 0) process.exit(1);
