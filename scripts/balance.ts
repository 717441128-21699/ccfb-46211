/* 多种子平衡测试：回合长度、掉毽责任分布 */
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
const styles: KickStyle[] = ['pan', 'ke', 'guai'];
const dt = 1 / 60;

const allKicks: number[] = [];
const dropperCounts: Record<string, number> = {};

for (const seed of [1, 7, 42, 99, 2026]) {
  const circle: CirclePlayer[] = PLAYERS.map((def, i) => ({
    def,
    isHuman: i === 0,
    slot: slots[i],
    pos: { x: Math.cos(slots[i]) * R, y: Math.sin(slots[i]) * R },
    animKick: null,
    animTime: 0,
  }));
  const engine = new GameEngine(
    SHUTTLECOCKS[0],
    circle,
    { onTrick: () => {}, onShout: () => {}, onRoundEnd: () => {}, onHud: () => {} },
    makeRng(seed),
  );
  let si = seed;
  for (let frame = 0; frame < 60 * 120; frame++) {
    const hi = engine.humanIndex();
    if (engine.claimant === hi) {
      const me = circle[hi];
      const sh = engine.shuttle;
      const d = Math.hypot(sh.pos.x - me.pos.x, sh.pos.y - me.pos.y);
      if (d <= me.def.reach && sh.pos.z <= 1.5 && sh.vel.z < 1.5) {
        engine.humanKick(styles[si++ % 3]);
      }
    }
    engine.update(dt);
  }
  for (const r of engine.rounds) {
    allKicks.push(r.kicks);
    const name = r.dropperName ?? '你自己';
    dropperCounts[name] = (dropperCounts[name] ?? 0) + 1;
  }
}

const touched = allKicks.filter((k) => k > 0);
const avg = touched.reduce((a, b) => a + b, 0) / Math.max(1, touched.length);
const zeroRounds = allKicks.filter((k) => k === 0).length;
console.log('总轮次:', allKicks.length);
console.log('平均回合脚数（不含 0 脚轮）:', avg.toFixed(1));
console.log('最长/最短回合:', Math.max(...allKicks), '/', Math.min(...allKicks));
console.log('0 脚即落地的轮次:', zeroRounds);
console.log('掉毽责任分布:', JSON.stringify(dropperCounts));

let ok = true;
const expect = (name: string, cond: boolean) => {
  console.log(`  ${cond ? '✓' : '✗'} ${name}`);
  if (!cond) ok = false;
};
expect('平均回合在 6~25 脚之间', avg >= 6 && avg <= 25);
expect('0 脚轮占比不超过 20%', zeroRounds / allKicks.length <= 0.2);
expect('电脑也会掉毽（责任不全在玩家）', Object.keys(dropperCounts).some((k) => k !== '你自己'));
console.log(ok ? '\n平衡测试通过 ✅' : '\n平衡测试失败 ❌');
if (!ok) process.exit(1);
