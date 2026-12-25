import { Vector3 } from 'three';
import { app, HitCard, praise, quiver, stars, WindBox, type Mode, type Pops } from '../app.ts';
import { music, sfx } from '../engine/audio.ts';
import { store } from '../store.ts';
import { btn, h, icon, IC } from '../ui/dom.ts';
import { BOWS, CHARS, LEVELS, WORLDS, starsFor, type Level } from '../../../shared/levels.ts';
import { loose, type Pull } from '../../../shared/meter.ts';
import { isLasting, posAt, shoot, type Impact } from '../../../shared/sim.ts';

export const SONG = ['koy', 'yayla', 'kar', 'fener'];

/** Tek kişilik bölüm */
export class Solo implements Mode {
  time = 0;
  scale = 1;
  private readonly l: Level;
  private readonly hp = new Map<number, number>();
  private readonly dead = new Map<number, number>();
  private readonly need: number;
  private broken = 0;
  private used = 0;
  private greens = 0;
  private points = 0;
  private state: 'ready' | 'play' | 'over' = 'ready';
  private hold = 0; // takip kamerası isabetten sonra ne kadar kalır
  private overIn = 0;
  private paused = false;
  private lastTick = 0;
  private shown = -1;
  private readonly wind = new WindBox();
  private readonly card = new HitCard();
  private readonly pops: Pops = app.pops();
  private readonly goal = h('div', { class: 'box' });
  private readonly quiver = h('div', { class: 'box quiver' });
  private readonly count = h('div', { class: 'count' });
  private readonly hand = h('div', { class: 'hand' }, h('i'), h('div', { class: 'box' }, 'Basılı tut, yeşilde bırak!'));

  constructor(id: number, private readonly exit: (to: 'levels' | 'menu') => void) {
    const l = (this.l = LEVELS[id]!), st = app.stage, sh = app.shooter;
    this.need = l.targets.filter((t) => !isLasting(t.kind)).length;
    for (const t of l.targets) this.hp.set(t.id, t.hp ?? 1);
    st.setWorld(l.world); st.placeOwl(false);
    st.clearArcher(1);
    st.setArcher(0, store.char, store.bow).set('aim');
    st.setTargets(l.targets);
    st.setCam('aim', true);
    music(SONG[l.world]!);
    this.time = l.goal === 'sure' ? -3 : 0;
    const zs = l.targets.filter((t) => t.kind !== 'shield').map((t) => -t.z).sort((a, b) => a - b);
    const mid = zs[Math.floor(zs.length / 2)]!;
    st.aimFov = Math.min(33, Math.max(22, (2 * Math.atan(5.4 / mid) * 180) / Math.PI));
    sh.reset();
    sh.green = l.green;
    sh.enabled = true;
    sh.ready = () => this.state === 'play' && !this.paused && st.mode === 'aim' && (!l.arrows || this.used < l.arrows);
    sh.onFire = (s) => this.fire(s);
    sh.onWeak = () => app.toast('Biraz daha uzun ger!', 1200);
    const first = id === 0 && !store.stars[0];
    const say = h('div', { class: 'box say' }, app.owl(), l.hint);
    app.show(
      this.pops.el,
      h('div', { class: 'hud-top' }, this.goal, this.wind.el),
      btn(icon(IC.pause, '#3b2a4a', '#fff', 0.9), () => this.pause(), 'sq tr', { title: 'Duraklat' }),
      this.quiver,
      ...(l.targets.some((t) => t.kind === 'target') ? [this.card.el] : []),
      this.count, say, ...(first ? [this.hand] : []),
    );
    sfx.hoot();
    setTimeout(() => say.remove(), 6500);
    const ban = h('div', { class: 'banner' }, h('b', {}, l.name), h('span', {}, `${WORLDS[l.world]!.name} ${(id % 6) + 1}`));
    app.ui.append(ban);
    setTimeout(() => ban.remove(), 1700);
    this.hud();
  }
  leave(): void { app.shooter.enabled = false; app.shooter.cancel(); this.scale = 1; }

  private hud(): void {
    const l = this.l;
    const left = Math.max(0, Math.ceil(l.time - Math.max(0, this.time)));
    const goal = l.goal === 'temizle' ? `Kalan ${this.need - this.broken}` : `${this.points} puan`;
    const next = l.goal === 'temizle' ? '' : l.stars.find((s) => s > this.points);
    this.goal.replaceChildren(
      ...(l.goal === 'sure' ? [h('b', { style: 'font-size:1.4em' }, String(left)), h('span', { class: 'muted' }, 'sn')] : []),
      h('b', {}, goal), next ? h('span', { class: 'muted row', style: 'gap:.25rem' }, icon(IC.star, '#ffb41f'), `${next}`) : l.goal === 'temizle' ? '' : stars(3));
    this.quiver.replaceChildren(...quiver(l.arrows, this.used));
    this.wind.set(l.wind[Math.min(this.used, l.wind.length - 1)]!);
  }

  private fire(p: Pull): void {
    const l = this.l, st = app.stage, wind = l.wind[Math.min(this.used, l.wind.length - 1)]!;
    this.hand.remove();
    const at = this.time;
    const alive = (id: number, t: number) => !((this.dead.get(id) ?? Infinity) <= t);
    const { shot: s, grade } = loose(p, l.green, wind, at, l.targets, alive, Math.random);
    if (grade === 2) this.greens++;
    const hit = shoot(s, wind, at, l.targets, alive);
    let kill = false;
    const g = l.targets.find((t) => t.id === hit.id);
    if (g && !isLasting(g.kind)) {
      const n = this.hp.get(g.id)! - 1;
      this.hp.set(g.id, n);
      if (n <= 0) { kill = true; this.dead.set(g.id, at + hit.t); }
    }
    this.used++;
    const lastArrow = l.arrows > 0 && this.used === l.arrows;
    const finale = l.goal === 'temizle' && this.dead.size === this.need;
    const cinema = store.slow && l.goal !== 'sure' && hit.t > 0.3 && hit.id > 0 && (hit.pts >= 10 && !!g && g.kind === 'target' || lastArrow || finale);
    st.fire(0, s, wind, at, hit, (h2) => this.land(h2, kill), cinema, grade === 2);
    if (cinema) this.hold = 1;
    this.hud();
  }
  private land(hit: Impact, kill: boolean): void {
    const st = app.stage, g = this.l.targets.find((t) => t.id === hit.id);
    if (!g) { if (hit.ground) sfx.ground(); sfx.miss(); this.pops.add(hit, 'Kaçtı', 'bad'); st.owl.oops(); this.after(); return; }
    st.strike(g.id, kill);
    this.points += hit.pts;
    if (kill) this.broken++;
    if (g.kind === 'target') {
      const c = posAt(g, this.time);
      sfx.thunk();
      this.card.add((hit.x - c.x) / g.r, (hit.y - c.y) / g.r);
      const [t, cls] = praise(hit);
      this.pops.add(hit, t, cls);
      if (hit.pts >= 10) { sfx.perfect(); st.owl.joy(1.6); st.flash = 0.5; st.bursts.boom(new Vector3(hit.x, hit.y, hit.z + 0.3), ['#ffd34d', '#ffffff', '#ff6f91'], 24, 3.4, 3); }
      else if (hit.pts >= 7) { sfx.good(); st.owl.joy(0.8); }
    } else if (g.kind === 'shield') { sfx.thunk(); this.pops.add(hit, 'Kalkan!', 'bad'); st.owl.oops(); }
    else {
      if (g.kind === 'gong') sfx.gong(); else if (kill) sfx.pop(); else sfx.thunk();
      this.pops.add(hit, kill ? (g.kind === 'gold' ? '+3 Altın!' : g.kind === 'lantern' ? 'Yandı!' : 'Güzel!') : `${this.hp.get(g.id)} kaldı`, g.kind === 'gold' ? 'big' : '');
      if (kill) st.owl.joy(0.7);
    }
    this.after();
  }
  private after(): void {
    this.hud();
    const l = this.l;
    if (this.state !== 'play') return;
    if ((l.goal === 'temizle' && this.broken === this.need) || (l.arrows > 0 && this.used >= l.arrows && !app.stage.inAir)) { this.state = 'over'; this.overIn = 1.3; }
  }

  update(dt: number): void {
    const l = this.l, st = app.stage, sh = app.shooter;
    if (this.hand.isConnected) this.hand.style.opacity = sh.drawing ? '0' : '1';
    if (this.paused) { this.scale = 0; return; }
    const slow = st.mode === 'follow';
    this.scale += ((slow && st.inAir ? 0.36 : 1) - this.scale) * Math.min(1, dt * 14);
    this.time += dt * this.scale;
    if (slow && !st.inAir) { this.hold -= dt; if (this.hold <= 0) st.setCam('aim'); }
    if (this.state === 'ready') {
      if (l.goal !== 'sure') this.state = 'play';
      else {
        const n = Math.ceil(-this.time);
        if (n !== this.lastTick && n >= 0) { this.lastTick = n; this.count.textContent = n ? String(n) : ''; if (n) sfx.tick(); else sfx.go(); }
        if (this.time >= 0) this.state = 'play';
      }
    }
    if (this.state === 'play' && l.goal === 'sure') {
      const left = Math.ceil(l.time - this.time);
      if (left !== this.shown) { this.shown = left; this.hud(); }
      if (left <= 5 && left > 0 && left !== this.lastTick) { this.lastTick = left; sfx.tick(); }
      if (this.time >= l.time) { this.state = 'over'; this.overIn = 1.4; sfx.go(); sh.cancel(); }
    }
    // Pembe çizgi nişana en yakın hedefin uzaklığını gösterir
    let best = Infinity;
    for (const t of l.targets) {
      if (t.kind === 'shield' || this.dead.has(t.id)) continue;
      const p = posAt(t, this.time);
      if (!p.on) continue;
      const d = Math.hypot(Math.atan2(p.x, -p.z) - st.aim.yaw, Math.atan2(p.y - 1.7, -p.z) - st.aim.pitch);
      if (d < best) { best = d; sh.distance = -p.z; }
    }
    if (this.state === 'over' && this.overIn > 0) { this.overIn -= dt; if (this.overIn <= 0) this.finish(); }
  }

  private pause(): void {
    if (this.paused || this.state === 'over') return;
    this.paused = true; app.shooter.cancel(); sfx.click();
    const close = () => { shade.remove(); box.remove(); this.paused = false; };
    const shade = h('div', { class: 'shade' });
    const box = h('div', { class: 'panel center', style: 'width:17rem' }, h('h2', { style: 'text-align:center' }, 'Mola'),
      btn('Devam', () => { sfx.click(); close(); }, 'mint'), btn('Baştan başla', () => { sfx.click(); app.to(() => new Solo(this.l.id, this.exit)); }), btn('Bölümler', () => { sfx.back(); this.exit('levels'); }));
    app.ui.append(shade, box);
  }

  private finish(): void {
    const l = this.l, st = app.stage, left = l.arrows - this.used, before = store.total;
    const n = starsFor(l, this.points, left, this.broken === this.need);
    const old = store.stars[l.id]!;
    app.shooter.enabled = false;
    if (n > old) { store.stars[l.id] = n; store.save(); }
    const me = st.archers[0]!;
    st.clearArrows();
    st.setTargets([]);
    st.setCam('result', true);
    me.draw = 0;
    me.set(n ? 'cheer' : 'sad');
    if (n) { sfx.win(); st.owl.joy(3); } else { sfx.lose(); st.owl.oops(); }
    const row = h('div', { class: 'bigstars' });
    const unlocked = [...CHARS, ...BOWS].filter((c) => c.stars > before && c.stars <= store.total).map((c) => c.name);
    const has = l.id < LEVELS.length - 1 && store.stars[l.id]! > 0;
    const need = l.goal === 'temizle' ? (this.broken < this.need ? `${this.need - this.broken} hedef kaldı` : `${left} ok artırdın`) : `${this.points} puan`;
    app.show(h('div', { class: 'panel result' },
      h('h2', {}, n === 3 ? 'Muhteşem!' : n === 2 ? 'Çok iyi!' : n === 1 ? 'Geçtin!' : 'Olmadı, tekrar dene'),
      row, h('div', {}, need),
      ...(this.greens ? [h('div', { style: 'color:var(--mint-d)' }, `${this.greens} yeşil atış`)] : []),
      ...(n < 3 ? [h('div', { class: 'muted' }, l.goal === 'temizle' ? (n ? `3 yıldız için ${l.stars[2]} ok artır` : 'Hepsini vurman gerek') : `${n + 1} yıldız için ${l.stars[n]} puan`)] : []),
      ...unlocked.map((u) => h('div', { class: 'box', style: 'justify-content:center;background:#ffeaa8' }, icon(IC.bow, '#ff5d86', '#fff'), `Açıldı: ${u}`)),
      ...(has ? [btn('Sonraki bölüm', () => { sfx.click(); app.to(() => new Solo(l.id + 1, this.exit)); }, 'pink')] : []),
      h('div', { class: 'row' }, btn([icon(IC.retry), 'Tekrar'], () => { sfx.click(); app.to(() => new Solo(l.id, this.exit)); }, `grow${n ? '' : ' pink'}`), btn('Bölümler', () => { sfx.back(); this.exit('levels'); }, 'grow'))));
    for (let i = 0; i < 3; i++) setTimeout(() => {
      row.append(icon(IC.star, i < n ? '#ffc21f' : '#dccfc6'));
      if (i < n) { row.lastElementChild!.classList.add('on'); sfx.star(i); if (i === 2) st.bursts.confetti(me.root.position.clone().add(new Vector3(0.4, 1.4, 0.6))); }
    }, 350 + i * 330);
  }
}
