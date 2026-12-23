import './ui/style.css';
import { app, portraits } from './app.ts';
import { loadAssets } from './engine/assets.ts';
import { preload, unlock, volume } from './engine/audio.ts';
import { Pace } from './engine/pace.ts';
import { PixelRenderer } from './engine/pixel.ts';
import { Menu } from './game/menus.ts';
import { Online } from './game/online.ts';
import { Shooter } from './game/shooter.ts';
import { Stage } from './game/stage.ts';
import { site } from './sporist.ts';
import { store } from './store.ts';
import { h } from './ui/dom.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
app.ui = $('ui');

function layout(): void {
  // 960x540 tasarım ölçüsü; küçük telefonda yazı okunur kalsın diye biraz büyük tutulur
  const u = Math.min(innerWidth / 960, innerHeight / 540), min = Math.min(0.84, innerWidth / 800, innerHeight / 430);
  document.documentElement.style.fontSize = `${16 * Math.max(u, min)}px`;
  $('turn').style.display = innerHeight > innerWidth * 1.15 ? 'grid' : 'none';
  if (app.stage) { app.stage.resize(innerWidth, innerHeight); app.stage.draw(); }
}
addEventListener('resize', layout);
layout();

async function boot(): Promise<void> {
  const bar = h('i');
  app.show(h('div', { class: 'logo center' }, h('span', {}, 'En iyi'), h('b', {}, 'Okçu')), h('div', { class: 'load' }, bar));
  const px = new PixelRenderer(canvas);
  await Promise.all([loadAssets((f) => { bar.style.width = `${5 + f * 90}%`; }), store.load(), document.fonts.load("16px 'Jersey 15'", 'Okçuğİ')]);
  portraits(px);
  app.stage = new Stage(px);
  app.shooter = new Shooter(app.stage, canvas, $<HTMLCanvasElement>('sight'));
  volume(store.music, store.sfx);
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  layout();
  const code = await site.room();
  // Davetle gelen ya da maç ortasında sayfayı yenileyen oyuncu doğrudan odaya girer
  if (code) Online.start('join', code.toUpperCase()); else Menu.open();
  const pace = new Pace((on) => { app.stage.setLight(on); layout(); });
  let last = performance.now();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    if (now - last < 9.5) return; // 120 Hz ekranda da saniyede 60 kare yeter, pil ve ısı için
    pace.tick(now - last);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    app.mode?.update(dt);
    const m = app.mode!;
    app.shooter.update(m.scale === 0 ? 0 : dt);
    app.stage.update(dt * m.scale, m.time);
    app.stage.draw();
    app.shooter.draw();
  };
  requestAnimationFrame(frame);
  site.ready();
  void preload('menu').catch(() => {}); // oyun açıldıktan sonra arkadan iner
}
boot().catch((e: unknown) => {
  console.error(e);
  app.show(h('div', { class: 'panel center', style: 'width:24rem;text-align:center' }, 'Oyun açılamadı. Tarayıcın 3 boyutlu çizimi (WebGL 2) desteklemiyor olabilir.', h('button', { class: 'btn pink', onclick: () => location.reload() }, 'Tekrar dene')));
  site.ready();
});
if (import.meta.env.DEV) Object.assign(window, { app, store, Online });
