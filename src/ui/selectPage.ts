import { PLAYERS, SHUTTLECOCKS, TRICKS } from '../data';
import { terminalSpeed } from '../physics';
import type { PlayerDef, ShuttlecockDef } from '../types';

export interface Selection {
  shuttle: ShuttlecockDef;
  human: PlayerDef;
  teammates: PlayerDef[];
}

export function renderSelectPage(mount: HTMLElement, onStart: (sel: Selection) => void): () => void {
  mount.innerHTML = `
  <div class="page select-page">
    <header class="page-head">
      <h1>胡同踢毽</h1>
      <p>选一枚毽子、挑一位踢毽人，剩下三位由电脑扮，围一圈传起来</p>
    </header>

    <section class="block">
      <h2>一、选毽子</h2>
      <div class="card-row" id="shuttle-row"></div>
    </section>

    <section class="block">
      <h2>二、选你自己</h2>
      <div class="card-row" id="player-row"></div>
    </section>

    <section class="block tricks-block">
      <h2>三、花样分值（先认个脸熟）</h2>
      <div class="trick-grid" id="trick-grid"></div>
    </section>

    <button class="big-btn" id="start-btn">进圈开踢 →</button>
  </div>`;

  let shuttle = SHUTTLECOCKS[0];
  let human = PLAYERS[0];

  const shuttleRow = mount.querySelector('#shuttle-row')!;
  const playerRow = mount.querySelector('#player-row')!;
  const trickGrid = mount.querySelector('#trick-grid')!;
  const startBtn = mount.querySelector('#start-btn')! as HTMLButtonElement;

  function swatch(color: number): string {
    return `#${color.toString(16).padStart(6, '0')}`;
  }

  SHUTTLECOCKS.forEach((d) => {
    const card = document.createElement('button');
    card.className = 'card';
    card.innerHTML = `
      <span class="dot" style="background:${swatch(d.featherColor)};border-color:${swatch(d.baseColor)}"></span>
      <strong>${d.name}</strong>
      <small>${d.desc}</small>
      <span class="stat">下落极速 ${terminalSpeed(d).toFixed(1)} m/s · 翻身 ${d.align.toFixed(1)}</span>`;
    card.addEventListener('click', () => {
      shuttle = d;
      refresh();
    });
    shuttleRow.appendChild(card);
  });

  PLAYERS.forEach((d) => {
    const card = document.createElement('button');
    card.className = 'card';
    card.innerHTML = `
      <span class="dot" style="background:${swatch(d.robeColor)}"></span>
      <strong>${d.name} · ${d.title}</strong>
      <small>${d.desc}</small>
      <span class="stat">速度 ${d.speed} · 够得着 ${d.reach}m · 失误 ${(d.errorRate * 100).toFixed(1)}%</span>`;
    card.addEventListener('click', () => {
      human = d;
      refresh();
    });
    playerRow.appendChild(card);
  });

  TRICKS.forEach((t) => {
    const cell = document.createElement('div');
    cell.className = 'trick-cell';
    cell.innerHTML = `<strong>${t.name}</strong><span class="trick-score">+${t.score}</span><small>${t.desc}</small>`;
    trickGrid.appendChild(cell);
  });

  function refresh(): void {
    [...shuttleRow.children].forEach((el, i) => el.classList.toggle('selected', SHUTTLECOCKS[i] === shuttle));
    [...playerRow.children].forEach((el, i) => el.classList.toggle('selected', PLAYERS[i] === human));
  }
  refresh();

  startBtn.addEventListener('click', () => {
    const teammates = PLAYERS.filter((p) => p.id !== human.id);
    onStart({ shuttle, human, teammates });
  });

  return () => {
    mount.innerHTML = '';
  };
}
