import './style.css';
import { Game } from './game/game';
import { Ui } from './game/ui';

const boot = async () => {
  await Promise.race([Promise.all([document.fonts.load('40px "Bagel Fat One"'), document.fonts.load('16px "Familjen Grotesk"')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => 0);
  let g: Game; try { g = new Game(document.getElementById('c') as HTMLCanvasElement); } catch (e) { console.error(e); document.body.dataset.state = 'fail'; return; }
  const ui = new Ui(g); g.load(1); ui.state('title'); (window as unknown as { game: Game }).game = g; let t = performance.now();
  const loop = (n: number) => { requestAnimationFrame(loop); const d = Math.min(0.1, (n - t) / 1000); t = n; if (d > 0) g.frame(d); }; requestAnimationFrame(loop);
};
void boot();
