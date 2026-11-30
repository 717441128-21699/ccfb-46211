import type {
  CirclePlayer,
  KickStyle,
  RoundRecord,
  ShuttlecockDef,
  TrickEvent,
} from './types';
import { TRICK_MAP } from './data';
import {
  applyKick,
  CONTACT_Z,
  createShuttle,
  predictLanding,
  step,
  type ShuttleState,
} from './physics';
import { chooseKickStyle, selectClaimant, steer, type Landing } from './ai';
import { dirBetween, slotPosition } from './projection';
import { defaultRng, type Rng } from './vec';

export type GamePhase = 'serve' | 'rally' | 'roundEnd';

export interface HudState {
  phase: GamePhase;
  kicks: number;
  score: number;
  claimantName: string | null;
  claimantIsHuman: boolean;
  /** 所有人都赶不到落点，这一脚大概率要掉 */
  hopeless: boolean;
  prompt: string;
  lastTrick: string | null;
  roundInfo: RoundRecord | null;
}

export interface EngineEvents {
  onTrick: (e: TrickEvent) => void;
  onShout: (playerIndex: number, text: string) => void;
  onRoundEnd: (rec: RoundRecord) => void;
  onHud: (h: HudState) => void;
}

const FIELD_RADIUS = 3.4;
const SERVE_DELAY = 0.8;
/** 发球点离圈位的水平距离，保证最近的人够得着 */
const SERVE_OFFSET = 1.6;

export class GameEngine {
  players: CirclePlayer[] = [];
  shuttle!: ShuttleState;
  phase: GamePhase = 'serve';
  kicks = 0;
  score = 0;
  claimant: number | null = null;
  hopeless = false;
  /** 最后一个真正碰到毽子的人，落地时由他记账 */
  lastTouch: number | null = null;
  rounds: RoundRecord[] = [];
  trickEvents: TrickEvent[] = [];

  private def: ShuttlecockDef;
  private rng: Rng;
  private events: EngineEvents;
  private serveTimer = 0;
  private roundTimer = 0;
  private styleHistory: KickStyle[] = [];
  private styleSet = new Set<KickStyle>();
  private lastTrick: string | null = null;
  private whiffCooldown = 0;
  /** 电脑对落点的估计误差（每次新飞行重新生成，模拟人眼判断不完美） */
  private estimateErr = { x: 0, y: 0 };
  private estimateTimer = 0;

  constructor(def: ShuttlecockDef, players: CirclePlayer[], events: EngineEvents, rng: Rng = defaultRng) {
    this.def = def;
    this.rng = rng;
    this.events = events;
    this.players = players;
    this.resetForServe();
  }

  get fieldRadius(): number {
    return FIELD_RADIUS;
  }

  private resetForServe(): void {
    // 发球点在玩家（圈位正下方）与圈心之间，高度够高，给足跑位时间
    const humanSlot = this.players[this.humanIndex()].slot;
    this.shuttle = createShuttle(this.def, {
      x: Math.cos(humanSlot) * SERVE_OFFSET,
      y: Math.sin(humanSlot) * SERVE_OFFSET,
      z: 3.2,
    });
    this.phase = 'serve';
    this.serveTimer = SERVE_DELAY;
    this.kicks = 0;
    this.claimant = null;
    this.lastTouch = null;
    this.hopeless = false;
    this.styleHistory = [];
    this.styleSet.clear();
    this.lastTrick = null;
    this.emitHud('开场发球，毽子落下来就开踢');
  }

  /** 玩家按键踢毽（盘/拐/磕） */
  humanKick(style: KickStyle): void {
    if (this.phase !== 'rally' && this.phase !== 'serve') return;
    if (this.claimant !== this.humanIndex()) {
      this.events.onShout(this.humanIndex(), '这脚不归我！');
      return;
    }
    this.doKick(this.humanIndex(), style);
  }

  humanIndex(): number {
    return this.players.findIndex((p) => p.isHuman);
  }

  private canContact(i: number): boolean {
    const p = this.players[i];
    const s = this.shuttle;
    const d = Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y);
    return d <= p.def.reach && s.pos.z <= 1.5 && s.pos.z >= 0.25;
  }

  private doKick(i: number, style: KickStyle): void {
    const p = this.players[i];
    const s = this.shuttle;
    if (!this.canContact(i)) {
      // 距离不够：伸脚踢空，短暂冷却防止连刷喊话
      if (this.whiffCooldown <= 0) {
        p.animKick = style;
        p.animTime = 0.35;
        this.events.onShout(i, '哎，够不着！');
        this.whiffCooldown = 0.8;
      }
      return;
    }
    this.whiffCooldown = 0;

    const edge = Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y) / p.def.reach;
    const foot = { x: p.pos.x, y: p.pos.y, z: CONTACT_Z };

    // 传给下家（围圈顺时针），拐踢会带点偏差
    const next = (i + 1) % this.players.length;
    const target = slotPosition(this.players[next].slot, FIELD_RADIUS);
    const dir = dirBetween(p.pos, target);

    const result = applyKick(s, this.def, style, foot, dir, p.def.power, this.rng);
    p.animKick = style;
    p.animTime = 0.5;
    this.lastTouch = i;

    if (result.hitFeather) {
      this.events.onShout(i, '踢毛上了！');
      this.lastTrick = null;
    } else {
      this.kicks += 1;
      this.styleHistory.push(style);
      this.styleSet.add(style);
      this.awardTricks(i, style, edge);
    }
    // 踢出去后重新预测、重新认领
    this.claimant = null;
    this.phase = 'rally';
    this.emitHud(this.lastTrick ? `花样：${this.lastTrick}` : '');
  }

  private awardTricks(i: number, style: KickStyle, edge: number): void {
    const push = (id: string) => {
      const t = TRICK_MAP[id];
      this.score += t.score;
      const ev: TrickEvent = {
        trickId: id,
        name: t.name,
        score: t.score,
        kickIndex: this.kicks,
        playerName: this.players[i].def.name,
        at: performance.now(),
      };
      this.trickEvents.push(ev);
      this.events.onTrick(ev);
      this.lastTrick = `${t.name} +${t.score}`;
    };

    // 基础脚分
    push(style);
    const h = this.styleHistory;
    if (h.length >= 2 && h[h.length - 1] === 'guai' && h[h.length - 2] === 'guai') {
      push('guailian');
    }
    if (h.length >= 3 && h.slice(-3).every((s) => s === 'pan')) {
      push('panlian');
    }
    if (this.styleSet.size >= 3) {
      push('sabian');
      this.styleSet.clear(); // 撒花凑齐一轮后重新计数
    }
    if (this.shuttle.passed3m) {
      push('guoshan');
      this.shuttle.passed3m = false;
    }
    if (edge > 0.82) {
      push('tiebu');
    }
    if (this.kicks === 10) push('manliu');
    if (this.kicks === 20) push('baihe');
  }

  update(dtRaw: number): void {
    const dt = Math.min(dtRaw, 1 / 30);
    this.whiffCooldown = Math.max(0, this.whiffCooldown - dt);

    for (const p of this.players) {
      if (p.animTime > 0) p.animTime = Math.max(0, p.animTime - dt);
      if (p.animTime === 0) p.animKick = null;
    }

    if (this.phase === 'serve') {
      this.serveTimer -= dt;
      // 发球：毽子从圈心上方自由飘落，进入正常物理
      const landed = step(this.shuttle, this.def, dt);
      this.updateClaim(landed, dt);
      if (this.serveTimer <= 0 && this.shuttle.pos.z < 1.5) {
        this.phase = 'rally';
      }
      if (landed) this.endRound();
      this.emitHudThrottled();
      return;
    }

    if (this.phase === 'roundEnd') {
      this.roundTimer -= dt;
      // 结束后毽子躺地上不再动
      if (this.roundTimer <= 0) this.resetForServe();
      return;
    }

    // rally
    const landed = step(this.shuttle, this.def, dt);
    this.updateClaim(landed, dt);

    if (landed) {
      this.endRound();
      return;
    }

    // 电脑认领人在合适窗口出脚
    if (this.claimant !== null) {
      const ci = this.claimant;
      const cp = this.players[ci];
      if (!cp.isHuman && this.canContact(ci)) {
        const style = chooseKickStyle(cp, this.rng);
        // 在够得着的边缘救球，失误率按贴近程度翻倍
        const edge =
          Math.hypot(this.shuttle.pos.x - cp.pos.x, this.shuttle.pos.y - cp.pos.y) / cp.def.reach;
        const stressed = edge > 0.8;
        const err = this.rng() < cp.def.errorRate * (stressed ? 2.4 : 1)
          ? (this.rng() < 0.4 ? 'whiff' : 'feather')
          : null;
        if (err === 'whiff') {
          cp.animKick = style;
          cp.animTime = 0.4;
          this.events.onShout(ci, '哎哟踢空了！');
          // 踢空后给毽子一点自由落体时间，下一帧不再立刻补脚
          this.claimant = null;
          this.whiffCooldown = 0.5;
        } else {
          // err === 'feather' 时 doKick 内部的踢毛概率自然会歪飞
          this.doKick(ci, style);
        }
      }
    }
    this.emitHudThrottled();
  }

  private updateClaim(landed: boolean, dt: number): void {
    if (landed || this.phase === 'roundEnd') return;
    const pred = predictLanding(this.shuttle, this.def);

    // 电脑按带误差的落点行动；每 0.35 秒重新估一次，越临近落地估得越准
    this.estimateTimer -= dt;
    if (this.estimateTimer <= 0) {
      this.estimateTimer = 0.35;
      // 毽子降到接触高度附近后误差快速收敛，给电脑一个最后扑步的机会
      const shrink = Math.min(1, Math.max(0.25, pred.t / 1.6));
      const mag = 0.3 * shrink;
      const ang = this.rng() * Math.PI * 2;
      this.estimateErr = { x: Math.cos(ang) * mag * this.rng(), y: Math.sin(ang) * mag * this.rng() };
    }
    const landing: Landing = {
      x: pred.x + this.estimateErr.x,
      y: pred.y + this.estimateErr.y,
      t: pred.t,
    };
    const decision = selectClaimant(this.players, landing, this.claimant);

    if (decision.changed && this.claimant !== null) {
      const old = this.players[this.claimant];
      if (!old.isHuman) this.events.onShout(this.claimant, '你来接！');
      this.events.onShout(decision.claimant, '我的！');
    } else if (this.claimant === null) {
      this.events.onShout(
        decision.claimant,
        this.players[decision.claimant].isHuman ? '归你，快过来！' : '我来！',
      );
    }
    this.claimant = decision.claimant;
    this.hopeless = decision.hopeless;

    // 移动：认领人追落点，其余回圈位
    this.players.forEach((p, i) => {
      const slotPos = slotPosition(p.slot, FIELD_RADIUS);
      const mv = steer(p, i === this.claimant, landing, slotPos, dt);
      p.pos.x += mv.x;
      p.pos.y += mv.y;
    });
  }

  private endRound(): void {
    if (this.phase === 'roundEnd') return;
    this.phase = 'roundEnd';
    this.roundTimer = 2.6;
    // 记账优先级：当前认领人 > 最后触毽人（踢空后认领被清空的情况）
    const responsible = this.claimant ?? this.lastTouch;
    const dropper = responsible !== null ? this.players[responsible].def.name : null;
    const rec: RoundRecord = {
      kicks: this.kicks,
      score: this.score,
      dropperName: responsible === this.humanIndex() ? null : dropper,
      at: performance.now(),
    };
    this.rounds.push(rec);
    if (responsible !== null) {
      this.events.onShout(
        responsible,
        this.players[responsible].isHuman ? '我的我的，没接住……' : '对不住，这脚漏了！',
      );
    }
    this.events.onRoundEnd(rec);
    this.emitHud('这一轮结束');
  }

  private hudClock = 0;
  private emitHudThrottled(): void {
    this.hudClock += 1 / 60;
    if (this.hudClock < 0.12) return;
    this.hudClock = 0;
    this.emitHud('');
  }

  private emitHud(prompt: string): void {
    const ci = this.claimant;
    this.events.onHud({
      phase: this.phase,
      kicks: this.kicks,
      score: this.score,
      claimantName: ci !== null ? this.players[ci].def.name : null,
      claimantIsHuman: ci !== null && this.players[ci].isHuman,
      hopeless: this.hopeless,
      prompt,
      lastTrick: this.lastTrick,
      roundInfo: this.phase === 'roundEnd' ? this.rounds[this.rounds.length - 1] : null,
    });
  }

  /** 当前落点（渲染标记用） */
  currentLanding(): Landing | null {
    if (this.phase === 'roundEnd') return null;
    const pred = predictLanding(this.shuttle, this.def);
    return { x: pred.x, y: pred.y, t: pred.t };
  }
}
