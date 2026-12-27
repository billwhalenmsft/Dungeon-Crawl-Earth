import './style.css';
import { Game } from './game/game';
const cv = document.getElementById('c') as HTMLCanvasElement;
const boot = () => {
  let g: Game; try { g = new Game(cv); } catch (e) { document.body.dataset.state = 'fail'; console.error(e); return; }
  document.body.classList.add('ready'); if (import.meta.env.DEV || location.hash === '#lab') (window as unknown as { game: Game }).game = g;
  let last = performance.now(); const tick = (t: number) => { requestAnimationFrame(tick); const dt = (t - last) / 1000; last = t; if (dt > 0) g.frame(dt); }; requestAnimationFrame(tick);
};
requestAnimationFrame(() => setTimeout(boot, 30));
