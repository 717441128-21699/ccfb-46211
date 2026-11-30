import { Container, Graphics, Text } from 'pixi.js';
import type { CirclePlayer, ShuttlecockDef } from './types';
import { project, type Camera } from './projection';
import { featherTip, type ShuttleState } from './physics';

/** 场地：青砖地、围圈线、中心花饰 */
export function buildField(cam: Camera, radius: number): Container {
  const c = new Container();
  const g = new Graphics();

  // 外圈椭圆（围圈站位线）
  const rx = radius * cam.scale;
  const ry = radius * cam.scale * cam.squash;
  g.ellipse(cam.cx, cam.cy, rx, ry).fill({ color: 0x8d7a5e, alpha: 0.35 });
  g.ellipse(cam.cx, cam.cy, rx, ry).stroke({ color: 0x5c4a35, width: 3, alpha: 0.8 });

  // 内圈青砖格
  g.ellipse(cam.cx, cam.cy, rx * 0.62, ry * 0.62).stroke({
    color: 0x6b5840,
    width: 1.5,
    alpha: 0.5,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p1 = project(cam, Math.cos(a) * radius * 0.18, Math.sin(a) * radius * 0.18);
    const p2 = project(cam, Math.cos(a) * radius * 0.95, Math.sin(a) * radius * 0.95);
    g.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ color: 0x6b5840, width: 1, alpha: 0.35 });
  }
  // 中心花饰
  const center = project(cam, 0, 0);
  g.circle(center.x, center.y, 8).fill({ color: 0xb03a2e, alpha: 0.7 });

  c.addChild(g);
  return c;
}

const FONT = { fontFamily: '"PingFang SC","Microsoft YaHei",sans-serif' };

/** 踢毽人：圆头、长袍、裤子、踢法动作腿 */
export class PlayerSprite {
  readonly root = new Container();
  private body = new Graphics();
  private label: Text;
  private bubble: Text;
  private bubbleBox = new Graphics();
  private bubbleTimer = 0;

  constructor(public player: CirclePlayer) {
    this.label = new Text({
      text: player.def.name + (player.isHuman ? '（你）' : ''),
      style: { ...FONT, fontSize: 15, fill: player.isHuman ? 0xffe08a : 0xf4ead6 },
    });
    this.label.anchor.set(0.5, 1);
    this.bubble = new Text({ text: '', style: { ...FONT, fontSize: 14, fill: 0x2a1f16 } });
    this.bubble.anchor.set(0.5, 1);
    this.bubbleBox.visible = false;
    this.bubble.visible = false;
    this.root.addChild(this.body, this.label, this.bubbleBox, this.bubble);
  }

  say(text: string, seconds = 1.4): void {
    this.bubble.text = text;
    this.bubbleTimer = seconds;
  }

  update(cam: Camera, dt: number, isClaimant: boolean): void {
    const p = project(cam, this.player.pos.x, this.player.pos.y, 0);
    this.root.x = p.x;
    this.root.y = p.y;
    // 近大远小
    const depth = (this.player.pos.y + 6) / 12;
    this.root.scale.set(0.9 + depth * 0.22);

    this.drawBody(isClaimant);
    this.label.x = 0;
    this.label.y = -64;

    if (this.bubbleTimer > 0) {
      this.bubbleTimer -= dt;
      this.bubble.visible = true;
      this.bubbleBox.visible = true;
      this.bubble.x = 0;
      this.bubble.y = -92;
      const w = Math.max(34, this.bubble.width + 16);
      this.bubbleBox.clear();
      this.bubbleBox.roundRect(-w / 2, -110, w, 24, 8).fill({ color: 0xfff6e0, alpha: 0.95 });
      this.bubbleBox.roundRect(-w / 2, -110, w, 24, 8).stroke({ color: 0x8a6f4d, width: 1 });
    } else {
      this.bubble.visible = false;
      this.bubbleBox.visible = false;
    }
  }

  private drawBody(isClaimant: boolean): void {
    const g = this.body.clear();
    const robe = this.player.def.robeColor;
    const pants = this.player.def.pantsColor;

    // 影子
    g.ellipse(0, 2, 16, 6).fill({ color: 0x000000, alpha: 0.25 });

    // 踢法动作：animTime 从 1 衰减到 0，抬腿幅度先大后小
    const k = this.player.animTime > 0 ? Math.sin(this.player.animTime * Math.PI) : 0;
    let legLift = 0;
    let legBack = 0;
    if (this.player.animKick === 'pan') legLift = 18 * k;
    if (this.player.animKick === 'ke') legLift = 24 * k;
    if (this.player.animKick === 'guai') {
      legLift = 14 * k;
      legBack = 12 * k;
    }

    // 两条腿
    g.moveTo(-5, -18).lineTo(-5 - legBack, -2 - legLift).stroke({ color: pants, width: 7, cap: 'round' });
    g.moveTo(5, -18).lineTo(5 + legBack, -2 - legLift).stroke({ color: pants, width: 7, cap: 'round' });
    // 鞋
    g.circle(-5 - legBack, -2 - legLift, 4).fill(0x1c1c1c);
    g.circle(5 + legBack, -2 - legLift, 4).fill(0x1c1c1c);

    // 长袍下摆
    g.moveTo(-13, -18).lineTo(-10, -44).lineTo(10, -44).lineTo(13, -18).closePath();
    g.fill({ color: robe, alpha: 0.95 });
    g.moveTo(-13, -18).lineTo(-10, -44).lineTo(10, -44).lineTo(13, -18).closePath();
    g.stroke({ color: 0x000000, width: 1, alpha: 0.25 });
    // 腰带
    g.moveTo(-11, -30).lineTo(11, -30).stroke({ color: 0xd9c27a, width: 3 });
    // 胳膊
    g.moveTo(-10, -42).lineTo(-16, -26 - legLift * 0.4).stroke({ color: robe, width: 6, cap: 'round' });
    g.moveTo(10, -42).lineTo(16, -26 - legLift * 0.4).stroke({ color: robe, width: 6, cap: 'round' });
    // 头
    g.circle(0, -53, 9).fill({ color: 0xe8c39e });
    g.circle(0, -58, 9).fill({ color: 0x2b211a }); // 头发/帽子
    g.roundRect(-9, -57, 18, 5, 2).fill({ color: 0x2b211a });

    if (isClaimant) {
      // 认领人脚下画个黄圈，告诉玩家“这脚归他/你”
      g.ellipse(0, 3, 20, 8).stroke({ color: 0xffd24a, width: 2.5, alpha: 0.95 });
    }
  }
}

/** 毽子：毽底（铜钱/胶皮圆盘）+ 三根羽毛，朝向跟物理 axis 走 */
export class ShuttleSprite {
  readonly root = new Container();
  private g = new Graphics();

  constructor(private def: ShuttlecockDef) {
    this.root.addChild(this.g);
  }

  update(cam: Camera, s: ShuttleState): void {
    const base = project(cam, s.pos.x, s.pos.y, s.pos.z);
    const tip3 = featherTip(s);
    const tip = project(cam, tip3.x, tip3.y, tip3.z);
    const g = this.g.clear();

    // 影子：高度越高越淡越小
    const shadow = project(cam, s.pos.x, s.pos.y, 0);
    const sa = Math.max(0.08, 0.3 - s.pos.z * 0.05);
    const sr = Math.max(3, 9 - s.pos.z * 1.1);
    g.ellipse(shadow.x, shadow.y, sr, sr * 0.45).fill({ color: 0x000000, alpha: sa });

    // 羽毛从毽底中心指向羽毛尖（投影后的朝向）
    const dx = tip.x - base.x;
    const dy = tip.y - base.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;

    // 三根羽毛，中间长两边短，带一点外撇
    const feathers: [number, number][] = [
      [0, 1.0],
      [0.32, 0.82],
      [-0.32, 0.82],
    ];
    for (const [spread, flen] of feathers) {
      const ex = tip.x + px * spread * 20;
      const ey = tip.y + py * spread * 20;
      const midX = base.x + ux * len * 0.55 * flen + px * spread * 10;
      const midY = base.y + uy * len * 0.55 * flen + py * spread * 10;
      g.moveTo(base.x + px * 2.5, base.y + py * 2.5)
        .quadraticCurveTo(midX, midY, ex, ey)
        .lineTo(base.x - px * 2.5, base.y - py * 2.5)
        .closePath()
        .fill({ color: this.def.featherColor, alpha: 0.92 })
        .stroke({ color: 0x000000, width: 0.6, alpha: 0.35 });
    }
    // 羽毛杆
    g.moveTo(base.x, base.y).lineTo(tip.x, tip.y).stroke({ color: 0xe8d8b0, width: 1.4, alpha: 0.9 });

    // 毽底：从羽毛方向看过去的圆盘，用椭圆近似
    const tilt = Math.abs(uy); // 朝向越竖直，圆盘越扁
    const rw = 8;
    const rh = 3 + tilt * 5;
    g.ellipse(base.x, base.y, rw, rh).fill({ color: this.def.baseColor });
    g.ellipse(base.x, base.y, rw * 0.45, rh * 0.5).fill({ color: 0xd9c27a, alpha: 0.8 }); // 钱孔
    g.ellipse(base.x, base.y, rw, rh).stroke({ color: 0x000000, width: 0.8, alpha: 0.4 });

    // 踢到羽毛歪飞时冒一缕歪线提示
    if (s.lastHitFeather && s.pos.z < 2.2) {
      g.moveTo(base.x - 6, base.y - 10)
        .lineTo(base.x - 14, base.y - 18)
        .stroke({ color: 0xff6b59, width: 1.5, alpha: 0.8 });
    }
  }
}

/** 落点预测标记（半透明小圈 + 倒计时竖线） */
export class LandingMarker {
  readonly root = new Container();
  private g = new Graphics();
  constructor() {
    this.root.addChild(this.g);
  }
  update(cam: Camera, x: number, y: number, t: number, visible: boolean): void {
    this.root.visible = visible;
    if (!visible) return;
    const p = project(cam, x, y, 0);
    const pulse = 1 + 0.15 * Math.sin(performance.now() / 120);
    this.g.clear();
    this.g.ellipse(p.x, p.y, 12 * pulse, 5 * pulse).stroke({ color: 0x7fd8ff, width: 2, alpha: 0.85 });
    this.g
      .moveTo(p.x, p.y - 4)
      .lineTo(p.x, p.y - 4 - Math.min(26, t * 14))
      .stroke({ color: 0x7fd8ff, width: 2, alpha: 0.6 });
  }
}
