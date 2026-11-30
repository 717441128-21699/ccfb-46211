import { TRICKS } from '../data';
import type { RoundRecord, TrickEvent } from '../types';

export interface ScorePageData {
  rounds: RoundRecord[];
  trickEvents: TrickEvent[];
  totalScore: number;
  totalKicks: number;
}

export function renderScorePage(
  mount: HTMLElement,
  data: ScorePageData,
  onBack: () => void,
  onAgain: () => void,
): () => void {
  const totalRounds = data.rounds.length;
  const best = data.rounds.reduce((m, r) => Math.max(m, r.kicks), 0);
  const humanDrops = data.rounds.filter((r) => r.dropperName === null).length;

  const trickCount = new Map<string, number>();
  for (const e of data.trickEvents) trickCount.set(e.trickId, (trickCount.get(e.trickId) ?? 0) + 1);

  mount.innerHTML = `
  <div class="page score-page">
    <header class="page-head">
      <h1>花样记分</h1>
      <p>这一场的脚数、花样和掉毽账都在这儿</p>
    </header>

    <section class="score-summary">
      <div class="sum-cell"><strong>${data.totalScore}</strong><span>总分</span></div>
      <div class="sum-cell"><strong>${data.totalKicks}</strong><span>累计脚数</span></div>
      <div class="sum-cell"><strong>${best}</strong><span>单轮最高</span></div>
      <div class="sum-cell"><strong>${totalRounds}</strong><span>轮数</span></div>
      <div class="sum-cell"><strong>${humanDrops}</strong><span>你掉的毽</span></div>
    </section>

    <section class="block">
      <h2>花样榜</h2>
      <div class="trick-grid" id="score-trick-grid"></div>
    </section>

    <section class="block">
      <h2>每轮记录</h2>
      <table class="round-table">
        <thead><tr><th>#</th><th>脚数</th><th>得分</th><th>没接住的人</th></tr></thead>
        <tbody id="round-tbody"></tbody>
      </table>
    </section>

    <section class="block" id="feed-block">
      <h2>花样流水</h2>
      <ul class="feed" id="trick-feed"></ul>
    </section>

    <div class="btn-row">
      <button class="ghost-btn" id="back-btn">← 回场上</button>
      <button class="big-btn" id="again-btn">再来一场</button>
    </div>
  </div>`;

  const grid = mount.querySelector('#score-trick-grid')!;
  TRICKS.forEach((t) => {
    const n = trickCount.get(t.id) ?? 0;
    const cell = document.createElement('div');
    cell.className = 'trick-cell' + (n === 0 ? ' zero' : '');
    cell.innerHTML = `<strong>${t.name}</strong><span class="trick-score">+${t.score}</span><small>本场 ${n} 次</small>`;
    grid.appendChild(cell);
  });

  const tbody = mount.querySelector('#round-tbody')!;
  data.rounds.forEach((r, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${i + 1}</td><td>${r.kicks}</td><td>${r.score}</td><td>${r.dropperName ?? '你自己'}</td>`;
    tbody.appendChild(tr);
  });
  if (data.rounds.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty">还没有踢过完整一轮</td></tr>`;
  }

  const feed = mount.querySelector('#trick-feed')!;
  const events = [...data.trickEvents].reverse().slice(0, 40);
  events.forEach((e) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="feed-name">${e.name}</span><span class="feed-who">${e.playerName} · 第${e.kickIndex}脚</span><span class="trick-score">+${e.score}</span>`;
    feed.appendChild(li);
  });
  if (events.length === 0) feed.innerHTML = `<li class="empty">还没有花样入账</li>`;

  mount.querySelector('#back-btn')!.addEventListener('click', onBack);
  mount.querySelector('#again-btn')!.addEventListener('click', onAgain);

  return () => {
    mount.innerHTML = '';
  };
}
