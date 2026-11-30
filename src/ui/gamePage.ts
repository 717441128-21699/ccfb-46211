import { Application, Container, Text } from 'pixi.js';
import { GameEngine, type HudState } from '../engine';
import { makeCamera, project } from '../projection';
import { LandingMarker, PlayerSprite, ShuttleSprite, buildField } from '../sprites';
import type { CirclePlayer, PlayerDef, ShuttlecockDef } from '../types';

const FONT = { fontFamily: '"PingFang SC","Microsoft YaHei",sans-serif' };

export interface GamePageHandles {
  dispose: () => void;
  getEngine: () => GameEngine;
}

export function renderGamePage(
  mount: HTMLElement,
  def: ShuttlecockDef,
  humanDef: PlayerDef,
  teammateDefs: PlayerDef[],
  onOpenScore: () => void,
): GamePageHandles {
  mount.innerHTML = `
  <div class="game-wrap">
    <div id="pixi-host" class="pixi-host"></div>
    <div class="hud" id="hud">
      <div class="hud-left">
        <span class="hud-pill">脚数 <b id="hud-kicks">0</b></span>
        <span class="hud-pill">得分 <b id="hud-score">0</b></span>
      </div>
      <div class="hud-center" id="hud-prompt">开场发球……</div>
      <div class="hud-right">
        <span class="hud-pill" id="hud-claim">—</span>
        <button class="mini-btn" id="score-btn">花样记分</button>
      </div>
    </div>
    <div class="toast" id="toast"></div>
    <div class="controls">
      <button class="kick-btn pan" data-kick="pan"><b>J</b>盘踢<small>脚内侧</small></button>
      <button class="kick-btn ke" data-kick="ke"><b>K</b>磕踢<small>膝盖顶</small></button>
      <button class="kick-btn guai" data-kick="guai"><b>L</b>拐踢<small>脚外侧</small></button>
    </div>
  </div>`;

  const host = mount.querySelector('#pixi-host')!;
  const kicksEl = mount.querySelector('#hud-kicks')!;
  const scoreEl = mount.querySelector('#hud-score')!;
  const claimEl = mount.querySelector('#hud-claim')!;
  const promptEl = mount.querySelector('#hud-prompt')!;
  const toastEl = mount.querySelector('#toast')!;
  const scoreBtn = mount.querySelector('#score-btn')! as HTMLButtonElement;

  // ---- 组装四人围圈：玩家固定在最下方 ----
  const slots = [Math.PI / 2, Math.PI, Math.PI * 1.5, 0]; // 你、左、上、右
  const R = 3.4;
  const mk = (d: PlayerDef, isHuman: boolean, slot: number): CirclePlayer => ({
    def: d,
    isHuman,
    slot,
    pos: { x: Math.cos(slot) * R, y: Math.sin(slot) * R },
    animKick: null,
    animTime: 0,
  });
  const circle = [
    mk(humanDef, true, slots[0]),
    mk(teammateDefs[0], false, slots[1]),
    mk(teammateDefs[1], false, slots[2]),
    mk(teammateDefs[2], false, slots[3]),
  ];

  const engine = new GameEngine(def, circle, {
    onTrick: (e) => floatText(`${e.name} +${e.score}`, 0xffd24a),
    onShout: (i, text) => playerSprites[i]?.say(text),
    onRoundEnd: (rec) => {
      showToast(
        `这一轮 ${rec.kicks} 脚 · ${rec.score} 分，${rec.dropperName === null ? '你' : rec.dropperName}没接住`,
      );
    },
    onHud: (h) => updateHud(h),
  });
  // 调试/自动化用：浏览器控制台可直接读引擎状态
  (window as unknown as { __engine: GameEngine }).__engine = engine;

  // ---- Pixi 舞台 ----
  let disposed = false;
  const app = new Application();
  const playerSprites: PlayerSprite[] = [];
  const popups: { text: Text; life: number }[] = [];
  let shuttleSprite!: ShuttleSprite;
  let marker!: LandingMarker;
  let worldLayer!: Container;

  function floatText(content: string, color: number): void {
    const t = new Text({
      text: content,
      style: {
        ...FONT,
        fontSize: 20,
        fill: color,
        fontWeight: '700',
        stroke: { color: 0x2a1c10, width: 4 },
      },
    });
    t.anchor.set(0.5);
    const s = engine.shuttle;
    const cam = makeCamera(app.renderer.width, app.renderer.height, R);
    // 飘字固定在场地上半区，避开玩家头顶的名字与喊话气泡
    const p = project(cam, s.pos.x, s.pos.y, Math.max(s.pos.z + 0.9, 2.4));
    t.position.set(p.x, p.y);
    worldLayer.addChild(t);
    popups.push({ text: t, life: 1.2 });
  }

  let toastTimer = 0;
  function showToast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    toastTimer = 2.4;
  }

  function updateHud(h: HudState): void {
    kicksEl.textContent = String(h.kicks);
    scoreEl.textContent = String(h.score);
    claimEl.textContent = h.claimantName ? `这脚：${h.claimantName}${h.claimantIsHuman ? '（你）' : ''}` : '等落点…';
    claimEl.classList.toggle('mine', h.claimantIsHuman);
    if (h.prompt) promptEl.textContent = h.prompt;
    else if (h.phase === 'serve') promptEl.textContent = '毽子发出来了，看落点！';
    else if (h.phase === 'roundEnd') promptEl.textContent = '本轮结束，马上重发……';
    else if (h.hopeless) promptEl.textContent = '⚠ 来不及了，这脚悬了！';
    else if (h.claimantIsHuman) promptEl.textContent = '轮到你了：走进黄圈，按 J / K / L 出脚';
    else promptEl.textContent = `${h.claimantName ?? '队友'} 去接，你回圈位等着`;
  }

  async function boot(): Promise<void> {
    await app.init({
      resizeTo: host as HTMLElement,
      background: 0x3a2f24,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio, 2),
      autoDensity: true,
    });
    if (disposed) {
      app.destroy(true);
      return;
    }
    host.appendChild(app.canvas);

    const cam = makeCamera(app.renderer.width, app.renderer.height, R);
    worldLayer = new Container();
    app.stage.addChild(worldLayer);
    worldLayer.addChild(buildField(cam, R));

    marker = new LandingMarker();
    worldLayer.addChild(marker.root);

    for (const cp of circle) {
      const ps = new PlayerSprite(cp);
      playerSprites.push(ps);
      worldLayer.addChild(ps.root);
    }
    shuttleSprite = new ShuttleSprite(def);
    worldLayer.addChild(shuttleSprite.root);

    app.ticker.add(() => {
      const dt = app.ticker.deltaMS / 1000;
      engine.update(dt);
      const c = makeCamera(app.renderer.width, app.renderer.height, R);

      circle.forEach((_cp, i) => playerSprites[i].update(c, dt, i === engine.claimant));
      shuttleSprite.update(c, engine.shuttle);
      const landing = engine.currentLanding();
      marker.update(c, landing?.x ?? 0, landing?.y ?? 0, landing?.t ?? 0, landing !== null);

      // 花样飘字上浮淡出
      for (let i = popups.length - 1; i >= 0; i--) {
        const pp = popups[i];
        pp.life -= dt;
        pp.text.y -= 26 * dt;
        pp.text.alpha = Math.max(0, pp.life / 1.2);
        if (pp.life <= 0) {
          worldLayer.removeChild(pp.text);
          pp.text.destroy();
          popups.splice(i, 1);
        }
      }
      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) toastEl.classList.remove('show');
      }
    });
  }
  void boot();

  // ---- 输入 ----
  function kick(style: 'pan' | 'ke' | 'guai'): void {
    engine.humanKick(style);
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'j') kick('pan');
    else if (k === 'k') kick('ke');
    else if (k === 'l') kick('guai');
  };
  window.addEventListener('keydown', onKey);

  mount.querySelectorAll<HTMLButtonElement>('.kick-btn').forEach((btn) => {
    btn.addEventListener('pointerdown', () => kick(btn.dataset.kick as 'pan' | 'ke' | 'guai'));
  });
  scoreBtn.addEventListener('click', onOpenScore);

  return {
    getEngine: () => engine,
    dispose: () => {
      disposed = true;
      window.removeEventListener('keydown', onKey);
      app.ticker.stop();
      app.destroy(true, true);
      mount.innerHTML = '';
    },
  };
}
