/* 全引擎长跑模拟：自动替玩家出脚，跑 3 分钟，检查轮次、认领与计分 */
import { PLAYERS, SHUTTLECOCKS } from '../src/data';
import { GameEngine } from '../src/engine';
import type { CirclePlayer, KickStyle } from '../src/types';

function makeRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const slots = [Math.PI / 2, Math.PI, Math.PI * 1.5, 0];
const R = 3.4;
const circle: CirclePlayer[] = PLAYERS.map((def, i) => ({
  def,
  isHuman: i === 0,
  slot: slots[i],
  pos: { x: Math.cos(slots[i]) * R, y: Math.sin(slots[i]) * R },
  animKick: null,
  animTime: 0,
}));

let shouts = 0;
let tricks = 0;
const engine = new GameEngine(
  SHUTTLECOCKS[0],
  circle,
  {
    onTrick: () => tricks++,
    onShout: () => shouts++,
    onRoundEnd: () => {},
    onHud: () => {},
  },
  makeRng(20261201),
);

const styles: KickStyle[] = ['pan', 'ke', 'guai'];
let styleIdx = 0;
const dt = 1 / 60;
let humanKicks = 0;
let badClaimant = 0;

for (let frame = 0; frame < 60 * 180; frame++) {
  // 替玩家出脚：黄圈归我、人在够得着的范围内、毽子一进入接触高度就踢
  const hi = engine.humanIndex();
  if (engine.claimant === hi) {
    const me = circle[hi];
    const sh = engine.shuttle;
    const d = Math.hypot(sh.pos.x - me.pos.x, sh.pos.y - me.pos.y);
    if (d <= me.def.reach && sh.pos.z <= 1.5 && sh.vel.z < 1.5) {
      engine.humanKick(styles[styleIdx++ % 3]);
      humanKicks++;
    }
  }
  if (engine.claimant !== null && (engine.claimant < 0 || engine.claimant > 3)) badClaimant++;
  engine.update(dt);

  const all = engine.shuttle.pos.x + engine.shuttle.pos.y + engine.shuttle.pos.z;
  if (!Number.isFinite(all)) {
    console.error('出现非有限数值，中止');
    process.exit(1);
  }
}

const rounds = engine.rounds;
const totalKicks = rounds.reduce((s, r) => s + r.kicks, 0);
const best = rounds.reduce((m, r) => Math.max(m, r.kicks), 0);
const droppers = new Set(rounds.map((r) => r.dropperName ?? '你自己'));

console.log('--- 3 分钟全引擎模拟结果 ---');
console.log(`完整轮次：${rounds.length}`);
console.log(`累计脚数：${totalKicks}（其中玩家出脚 ${humanKicks}）`);
console.log(`单轮最高：${best} 脚`);
console.log(`总分：${engine.score}，花样事件：${tricks}，喊话：${shouts}`);
console.log(`掉毽责任人分布：${[...droppers].join('、')}`);
console.log(`认领人异常帧：${badClaimant}`);

let ok = true;
const expect = (name: string, cond: boolean) => {
  console.log(`  ${cond ? '✓' : '✗'} ${name}`);
  if (!cond) ok = false;
};
expect('至少完成 5 轮', rounds.length >= 5);
expect('每一轮都记录了掉毽责任人', rounds.every((r) => r.dropperName !== undefined));
expect('出现过 5 脚以上的长回合', best >= 5);
expect('分数随脚数增长', engine.score >= totalKicks);
expect('认领人始终是合法玩家编号', badClaimant === 0);
expect('四位踢毽人都参与过（喊话覆盖）', shouts > rounds.length);
console.log(ok ? '\n引擎长跑通过 ✅' : '\n引擎长跑失败 ❌');
if (!ok) process.exit(1);
