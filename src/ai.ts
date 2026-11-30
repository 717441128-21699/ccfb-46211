import type { CirclePlayer, KickStyle } from './types';
import type { Rng } from './vec';

/** 落点预测结果 */
export interface Landing {
  x: number;
  y: number;
  /** 预计落地剩余秒数 */
  t: number;
}

/** 认领结果：只有 claimant 会去接，其他人让球 */
export interface ClaimDecision {
  claimant: number;
  /** 本轮谁都赶不到时为 true，最近的人仍会跑去救但大概率失败 */
  hopeless: boolean;
  /** 与上一任认领人相比是否换了人（用来喊“你来接”） */
  changed: boolean;
}

function dist(px: number, py: number, lx: number, ly: number): number {
  return Math.hypot(px - lx, py - ly);
}

/** 赶到落点需要的时间 */
export function timeToReach(p: CirclePlayer, l: Landing): number {
  return dist(p.pos.x, p.pos.y, l.x, l.y) / p.def.speed;
}

/**
 * 每帧重新决定谁来接这一脚。
 * 规则：
 *  - 能在落地前赶到的人里，选离落点最近的；
 *  - 现任认领人仍然赶得到就不换（防止两个人来回抢）；
 *  - 谁都赶不到时，交给离落点最近的人去救，救不到就算他掉的；
 *  - 两个人永远不会同时追同一个落点。
 */
export function selectClaimant(
  players: CirclePlayer[],
  landing: Landing,
  current: number | null,
): ClaimDecision {
  const slack = 0.18; // 反应余量
  const feasible = players
    .map((p, i) => ({ i, t: timeToReach(p, landing), d: dist(p.pos.x, p.pos.y, landing.x, landing.y) }))
    .filter((c) => c.t <= landing.t + slack);

  let next: number;
  let hopeless = false;
  if (feasible.length === 0) {
    hopeless = true;
    next = players
      .map((p, i) => ({ i, d: dist(p.pos.x, p.pos.y, landing.x, landing.y) }))
      .sort((a, b) => a.d - b.d)[0].i;
  } else if (current !== null && feasible.some((c) => c.i === current)) {
    next = current;
  } else {
    next = feasible.sort((a, b) => a.d - b.d)[0].i;
  }
  return { claimant: next, hopeless, changed: current !== null && current !== next };
}

/**
 * 移动指令：认领人奔落点，其他人回自己的圈位。
 * 返回本帧期望速度向量。
 */
export function steer(
  p: CirclePlayer,
  isClaimant: boolean,
  landing: Landing | null,
  slotPos: { x: number; y: number },
  dt: number,
): { x: number; y: number } {
  const target = isClaimant && landing ? { x: landing.x, y: landing.y } : slotPos;
  const dx = target.x - p.pos.x;
  const dy = target.y - p.pos.y;
  const d = Math.hypot(dx, dy);
  // 认领人到了落点附近就停下等毽子下来；其他人回位也留出停步距离
  const stopAt = isClaimant ? p.def.reach * 0.45 : 0.08;
  if (d <= stopAt) return { x: 0, y: 0 };
  const step = Math.min(d, p.def.speed * dt);
  return { x: (dx / d) * step, y: (dy / d) * step };
}

/** 电脑选踢法：各角色有自己的偏好，拐踢偶尔为之 */
export function chooseKickStyle(p: CirclePlayer, rng: Rng): KickStyle {
  const roll = rng();
  switch (p.def.id) {
    case 'dage': // 磕踢王
      return roll < 0.45 ? 'ke' : roll < 0.85 ? 'pan' : 'guai';
    case 'ayan': // 花毽客，拐踢多
      return roll < 0.25 ? 'guai' : roll < 0.6 ? 'pan' : 'ke';
    case 'xiaoyan': // 快手爱盘
      return roll < 0.7 ? 'pan' : roll < 0.9 ? 'ke' : 'guai';
    default: // 老李：稳扎稳打
      return roll < 0.65 ? 'pan' : roll < 0.9 ? 'ke' : 'guai';
  }
}

/** 电脑选踢法：各角色有自己的偏好，拐踢偶尔为之 */
