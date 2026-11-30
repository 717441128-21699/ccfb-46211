import './styles.css';
import { renderSelectPage, type Selection } from './ui/selectPage';
import { renderGamePage, type GamePageHandles } from './ui/gamePage';
import { renderScorePage } from './ui/scorePage';

const app = document.querySelector<HTMLDivElement>('#app')!;
let selection: Selection | null = null;
let game: GamePageHandles | null = null;

function mount(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'screen-mount';
  app.innerHTML = '';
  app.appendChild(el);
  return el;
}

function goSelect(): void {
  game?.dispose();
  game = null;
  const el = mount();
  renderSelectPage(el, (sel) => {
    selection = sel;
    goGame();
  });
}

function goGame(): void {
  if (!selection) return goSelect();
  const el = mount();
  game = renderGamePage(el, selection.shuttle, selection.human, selection.teammates, goScore);
}

function goScore(): void {
  if (!game) return goSelect();
  const engine = game.getEngine();
  const el = mount();
  renderScorePage(
    el,
    {
      rounds: engine.rounds,
      trickEvents: engine.trickEvents,
      totalScore: engine.score,
      totalKicks: engine.rounds.reduce((s, r) => s + r.kicks, 0),
    },
    () => goGameKeep(),
    () => goSelect(),
  );
}

/** 从记分页回场上：重建 Pixi 舞台，但保留同一局的比分流水 */
function goGameKeep(): void {
  if (!selection) return goSelect();
  const old = game;
  const snapshot = old
    ? (() => {
        const e = old.getEngine();
        return { rounds: [...e.rounds], trickEvents: [...e.trickEvents], score: e.score };
      })()
    : null;
  old?.dispose();
  const el = mount();
  game = renderGamePage(el, selection.shuttle, selection.human, selection.teammates, goScore);
  if (snapshot) {
    const e = game.getEngine();
    e.rounds = snapshot.rounds;
    e.trickEvents = snapshot.trickEvents;
    e.score = snapshot.score;
  }
}

goSelect();
