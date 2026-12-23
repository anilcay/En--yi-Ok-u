import { Vector3 } from 'three';
import { app, HitCard, praise, quiver, WindBox, type Mode, type Pops } from '../app.ts';
import { music, preload, sfx } from '../engine/audio.ts';
import { net, type NetState } from '../net.ts';
import { site } from '../sporist.ts';
import { store } from '../store.ts';
import { btn, h, icon, IC } from '../ui/dom.ts';
import { Menu } from './menus.ts';
import { makeRound, windFor, type RoundInfo } from '../../../shared/duel.ts';
import { EMOTES, type HitInfo, type MatchView, type RoomView, type ToClient } from '../../../shared/protocol.ts';
import { loose, scatterRng, type Grade, type Pull } from '../../../shared/meter.ts';
import { isLasting, posAt, shoot, type Impact, type Shot } from '../../../shared/sim.ts';

/** Aynı yazıyı her karede yeniden yazmak sayfayı boşuna yeniden düzenletir */
const setText = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };

type Want = 'quick' | 'create' | 'join' | 'resume';

/** Online maç. Skoru ve kazananı sunucu söyler; burası gösterir ve kendi atışını hemen canlandırır. */
export class Online implements Mode {
  static readonly it = new Online();
  static start(want: Want, code = ''): void { app.to(Online.it); Online.it.begin(want, code); }

  time = 0;
  scale = 1;
  private want: Want | null = null;
  private code = '';
  room: RoomView | null = null;
  private info: RoundInfo | null = null;
  private key = ''; // hangi raund kurulu
  private matchId = '';
  private view = ''; // hangi ekran açık
  private used = 0; // kendi attığım ok
  private readonly dead = new Map<number, number>();
  private pops!: Pops;
  private wind!: WindBox;
  private card!: HitCard;
  private el: Record<string, HTMLElement> = {};
  private tick = -1;
  private aimIn = 0;
  private foe = { y: 0, p: 0, d: 0, at: 0 };
  private started = '';

  private get me(): number { return Math.max(0, this.room?.seats.findIndex((s) => s?.id === net.id) ?? 0); }
  /** Sunucudaki koltuk → sahnedeki yer (ben hep soldayım) */
  private spot(seat: number): number { return seat === this.me ? 0 : 1; }

  private begin(want: Want, code: string): void {
    this.want = want; this.code = code; this.room = null; this.view = ''; this.key = ''; this.matchId = '';
    app.shooter.enabled = false;
    void preload('duel').catch(() => {});
    net.onMessage = (m) => this.on(m);
    net.onState = (s) => this.net(s);
    if (net.state === 'on') this.ask(); else { this.waiting('Bağlanılıyor…'); net.open(); }
  }
  leave(): void {
    app.shooter.enabled = false; app.shooter.cancel();
    net.send({ k: 'leave' });
    net.onMessage = () => {}; net.onState = () => {};
    // "leave" gitsin diye bağlantı hemen kesilmez
    setTimeout(() => { if (app.mode !== this) net.close(); }, 400);
    site.setRoom(null);
    this.room = null; this.want = null;
    app.stage.clearArcher(1); app.stage.placeOwl(false);
  }
  private quit(): void { sfx.back(); Menu.open(); }

  private ask(): void {
    const w = this.want;
    this.want = null;
    if (w === 'quick') net.send({ k: 'quick' });
    else if (w === 'create') net.send({ k: 'create' });
    else if (w === 'join' || w === 'resume') net.send({ k: 'join', code: this.code });
  }
  private net(s: NetState): void {
    document.querySelector('.net')?.remove();
    if (s === 'on') {
      if (this.want) this.ask();
      // Kısa kopmada oda sunucuda durur; durmuyorsa kodla yeniden girmeyi dene
      else if (this.room) { const c = this.room.code; setTimeout(() => net.send({ k: 'join', code: c }), 150); }
      return;
    }
    if (s === 'replaced' || s === 'refused') {
      app.ui.append(h('div', { class: 'shade' }), h('div', { class: 'panel center', style: 'width:22rem;text-align:center' }, s === 'replaced' ? 'Oyun başka bir sekmede açıldı.' : 'Kimliğin doğrulanamadı. Sayfayı yenileyip tekrar dene.', btn('Menüye dön', () => this.quit(), 'pink')));
      return;
    }
    if (s === 'retry') app.ui.append(h('div', { class: 'box net' }, this.room ? 'Bağlantı koptu, geri dönülüyor…' : 'Sunucuya ulaşılamıyor, tekrar deneniyor…', btn('Vazgeç', () => this.quit(), 'small')));
  }

  private on(m: ToClient): void {
    switch (m.k) {
      case 'room': this.sync(m.room); break;
      case 'left': if (this.room) { app.toast('Odadan çıkıldı'); Menu.open(); } break;
      case 'error': {
        if (m.code === 'kimlik') break;
        const t = m.text; Menu.open(); setTimeout(() => app.toast(t, 3500), 50); break;
      }
      case 'aim': this.foe = { y: m.y, p: m.p, d: m.d, at: performance.now() }; break;
      case 'shot': if (this.info && this.spot(m.s) === 1) this.foeShot({ yaw: m.y, pitch: m.p, power: m.w }, m.n, m.t, m.g); break;
      case 'hit': this.hit(m.h, m.score); break;
      case 'deny': this.used = Math.max(0, this.used - 1); this.hud(); break;
      case 'emote': this.emote(m.s, m.i); break;
    }
  }

  // --- sunucunun söylediği duruma geç
  private sync(r: RoomView): void {
    const old = this.room;
    this.room = r;
    if (old?.code !== r.code) site.setRoom(r.code, r.quick);
    if (old && r.phase === 'wait' && r.seats.filter(Boolean).length > old.seats.filter(Boolean).length) sfx.join();
    const m = r.match;
    if (r.phase === 'wait' || !m) { this.matchId = ''; this.lobby(); return; }
    if (m.id !== this.matchId) {
      const again = this.matchId !== '';
      this.matchId = m.id; this.key = ''; this.view = '';
      const w = [...m.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 4;
      app.stage.setWorld(w); app.stage.placeOwl(true);
      this.dress();
      if (again && old?.quick && old.seats.some((s) => s?.bot) && !r.seats.some((s) => s?.bot)) app.toast('Gerçek rakip geldi, maç baştan!', 2600);
      if (r.phase !== 'end') { site.gameStart(); this.started = m.id; }
      music('duel');
    }
    const key = `${m.id}:${m.round}:${m.seed}`;
    if (r.phase === 'intro') { this.versus(); return; }
    if (r.phase === 'ready' || r.phase === 'play') {
      if (this.key !== key) this.setup(m, key);
      if (r.phase === 'play' && this.el.count) this.el.count.textContent = '';
    }
    if (r.phase === 'between' && this.view !== `b${key}`) { this.view = `b${key}`; if (!this.pops || !this.el.duel) this.setup(m, key); this.between(m); }
    if (r.phase === 'end' && this.view !== `e${m.id}`) { this.view = `e${m.id}`; this.end(m); } else if (r.phase === 'end') this.endButtons();
    this.hud();
  }
  private dress(): void {
    const st = app.stage;
    this.room!.seats.forEach((s, i) => { const at = this.spot(i); if (s) st.setArcher(at, s.char, s.bow); else st.clearArcher(at); });
  }

  // --- bekleme ekranları
  private waiting(text: string): void {
    const st = app.stage;
    st.setWorld(0); st.placeOwl(false); st.setTargets([]); st.clearArcher(1); st.setArcher(0, store.char, store.bow); st.setCam('menu', true);
    music('menu');
    app.show(h('div', { class: 'panel result' }, h('h2', {}, text), btn('Vazgeç', () => this.quit())));
  }
  private lobby(): void {
    const r = this.room!, st = app.stage, sig = JSON.stringify([r.seats, r.owner, r.until]);
    if (this.view === sig) return;
    this.view = sig; this.key = ''; this.info = null; this.el = {};
    app.shooter.enabled = false;
    st.setWorld(0); st.setTargets([]); st.placeOwl(!r.quick);
    music('menu');
    if (r.quick) {
      st.clearArcher(1); st.setArcher(0, store.char, store.bow).set('idle'); st.setCam('menu', true);
      this.el.wait = h('div', { style: 'font-size:3rem;font-weight:700;color:var(--pink)' });
      app.show(h('div', { class: 'panel result' }, h('h2', {}, 'Rakip aranıyor…'), this.el.wait, h('div', { class: 'muted' }, 'Kimse gelmezse bir bot katılır. Gerçek rakip gelince maç baştan başlar.'), btn('Vazgeç', () => this.quit())));
      return;
    }
    this.dress(); st.setCam('versus', true); st.archers.forEach((a) => a?.set('wave'));
    const mine = r.owner === net.id, full = r.seats.every(Boolean), foe = r.seats[1 - this.me];
    app.show(
      h('div', { class: 'panel', style: 'left:50%;top:.7rem;translate:-50% 0;flex-direction:row;align-items:center;gap:1.1rem;padding:.5rem .9rem;white-space:nowrap' },
        h('div', {}, r.title), h('div', { class: 'code' }, r.code), btn('Daveti kopyala', () => void this.copy(r.code), 'sky small'), btn('Çık', () => this.quit(), 'small')),
      h('div', { class: 'vs' }, h('div', { class: 'box tag l' }, r.seats[this.me]?.name ?? ''), foe ? h('div', { class: 'box tag rr' }, foe.name, foe.online ? '' : ' (koptu)') : h('div', { class: 'box tag rr muted' }, 'Arkadaşın bekleniyor…')),
      h('div', { class: 'row', style: 'left:50%;bottom:1rem;translate:-50% 0' },
        ...(mine ? [full ? btn('Maçı başlat', () => { sfx.go(); net.send({ k: 'start' }); }, 'pink') : btn('Bot ekle', () => { sfx.click(); net.send({ k: 'bot' }); })] : [h('div', { class: 'box' }, 'Oda sahibi başlatacak')])));
  }
  private async copy(code: string): Promise<void> {
    sfx.click();
    const url = await site.invite(code), text = url || code;
    if (matchMedia('(pointer: coarse)').matches && navigator.share) { try { await navigator.share({ title: 'En iyi Okçu', text: `Okçulukta kapışalım! Oda kodu: ${code}`, ...(url ? { url } : {}) }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); app.toast(url ? 'Davet bağlantısı kopyalandı' : 'Oda kodu kopyalandı'); } catch {
      // Site panoya izin vermiyorsa seçili metin göster
      const i = h('input', { readonly: true, style: 'font-size:.9rem' }); i.value = text;
      const box = h('div', { class: 'panel center', style: 'width:24rem' }, 'Bu daveti kopyalayıp gönder:', i, btn('Tamam', () => box.remove(), 'mint'));
      app.ui.append(box); i.focus(); i.select();
    }
  }

  // --- maç ekranları
  private versus(): void {
    if (this.view === 'vs') return;
    this.view = 'vs';
    const st = app.stage, r = this.room!;
    app.shooter.enabled = false;
    st.setTargets([]); this.dress(); st.setCam('versus', true);
    st.archers[0]?.set('cheer'); setTimeout(() => st.archers[1]?.set('cheer'), 500);
    sfx.win();
    app.show(h('div', { class: 'vs' }, h('b', {}, 'VS'), h('div', { class: 'box tag l' }, r.seats[this.me]!.name), h('div', { class: 'box tag rr' }, r.seats[1 - this.me]!.name)));
  }

  private setup(m: MatchView, key: string): void {
    const st = app.stage, sh = app.shooter;
    this.key = key; this.view = key;
    const info = (this.info = makeRound(m.type, m.seed));
    this.dead.clear();
    for (const id of m.popped) this.dead.set(id, -1);
    st.setTargets(info.targets);
    for (const id of m.popped) st.strike(id, true);
    this.dress();
    st.archers.forEach((a) => a?.set('aim'));
    st.setCam('aim', true);
    st.aimFov = { hedef: 26, balon: 33, gezgin: 27, altin: 23 }[m.type];
    sh.reset(); sh.green = info.green; sh.enabled = true;
    this.used = m.shots[this.me]!;
    this.tick = -1;
    sh.ready = () => this.room?.phase === 'play' && net.state === 'on' && this.time >= 0 && this.time < info.time && (!info.arrows || this.used < info.arrows);
    sh.onFire = (s) => this.fire(s);
    sh.onWeak = () => app.toast('Biraz daha uzun ger!', 1200);
    this.pops = app.pops(); this.wind = new WindBox(); this.card = new HitCard();
    const pl = (i: number) => {
      const s = this.room!.seats[i], mine = i === this.me;
      const sc = h('div', { class: 'sc' }, '0'), wins = h('div', { class: 'wins' });
      this.el[`sc${i}`] = sc; this.el[`w${i}`] = wins;
      return (this.el[`pl${i}`] = h('div', { class: `box pl ${mine ? 'me' : 'foe r'}` }, app.face(s?.char ?? 0), h('div', { class: 'grow' }, h('div', { class: 'nm' }, s?.name ?? ''), wins), sc));
    };
    this.el.clock = h('div', { class: 'box clock' });
    this.el.count = h('div', { class: 'count' });
    this.el.quiver = h('div', { class: 'box quiver' });
    this.el.duel = h('div', { class: 'duel' }, pl(this.me), this.el.clock, pl(1 - this.me));
    app.show(this.pops.el, this.el.duel, h('div', { style: 'left:50%;top:4.9rem;translate:-50% 0' }, this.wind.el), this.el.quiver, ...(info.type === 'balon' ? [] : [this.card.el]), this.el.count, ...this.emoteUi());
    if (this.room!.phase === 'ready') {
      const b = h('div', { class: 'banner' }, h('b', {}, info.title), h('span', {}, info.hint));
      app.ui.append(b); setTimeout(() => b.remove(), 2600);
      sfx.hoot();
    }
    for (const x of m.hits) this.mark(x);
    this.hud();
  }
  private hud(): void {
    const r = this.room, m = r?.match, info = this.info;
    if (!m || !info || !this.el.duel) return;
    for (const i of [0, 1]) {
      this.el[`sc${i}`]!.textContent = String(m.score[i]);
      this.el[`w${i}`]!.replaceChildren(...[0, 1].map((k) => h('i', { class: k < m.wins[i]! ? 'on' : '' })));
      this.el[`pl${i}`]!.classList.toggle('off', r.seats[i]?.online === false);
    }
    this.wind.set(windFor(info, this.used));
    this.el.quiver!.replaceChildren(...quiver(info.arrows, this.used));
  }

  private alive = (id: number, t: number): boolean => !((this.dead.get(id) ?? Infinity) <= t);
  private fire(p: Pull): void {
    const info = this.info!, t = this.time, n = this.used++;
    const w = windFor(info, n);
    net.send({ k: 'shot', n, y: p.yaw, p: p.pitch, h: p.held, t });
    const { shot: s, grade } = loose(p, info.green, w, t, info.targets, this.alive, scatterRng(this.room!.match!.seed, this.me, n));
    app.stage.fire(0, s, w, t, shoot(s, w, t, info.targets, this.alive), (h2) => this.land(h2, true), false, grade === 2);
    this.hud();
  }
  private foeShot(s: Shot, n: number, t: number, grade: Grade): void {
    const info = this.info!, w = windFor(info, n);
    const a = app.stage.archers[1];
    if (a) { a.yaw = s.yaw; a.pitch = s.pitch; a.draw = 0; }
    this.foe.d = 0;
    app.stage.fire(1, s, w, t, shoot(s, w, t, info.targets, this.alive), (h2) => this.land(h2, false), false, grade === 2);
  }
  /** Okun ekranda ulaştığı an: yalnızca görüntü ve ses. Puanı sunucudan gelen `hit` yazar. */
  private land(hit: Impact, mine: boolean): void {
    const g = this.info?.targets.find((t) => t.id === hit.id), st = app.stage;
    if (!g) { if (mine) { if (hit.ground) sfx.ground(); sfx.miss(); } return; }
    if (!this.alive(g.id, this.time - 0.001)) return;
    st.strike(g.id, !isLasting(g.kind));
    if (!isLasting(g.kind)) { this.dead.set(g.id, this.time); sfx.pop(); } else sfx.thunk();
  }
  private hit(x: HitInfo, score: [number, number]): void {
    const m = this.room?.match, info = this.info;
    if (!m || !info) return;
    m.score = score;
    const mine = x.seat === this.me, g = info.targets.find((t) => t.id === x.id), st = app.stage;
    if (g && !isLasting(g.kind) && !this.dead.has(g.id)) { st.strike(g.id, true); this.dead.set(g.id, x.t); }
    const z = g?.z ?? -30;
    if (g) {
      this.mark(x);
      const [t, cls] = info.type === 'balon' ? [`+${x.pts}`, x.pts > 1 && mine ? 'big' : ''] : praise({ ...x, z, ground: false });
      this.pops.add({ x: x.x, y: x.y, z }, mine ? t : `+${x.pts}`, mine ? cls : 'foe');
      if (mine && x.pts >= 10) { sfx.perfect(); st.flash = 0.4; st.owl.joy(1.4); st.bursts.boom(new Vector3(x.x, x.y, z + 0.3), ['#ffd34d', '#ffffff', '#ff6f91'], 22, 3.2, 3); }
      else if (mine && (x.pts >= 7 || info.type === 'balon')) { sfx.good(); st.owl.joy(0.6); }
    } else if (mine) { this.pops.add({ x: x.x, y: Math.max(0.4, x.y), z }, 'Kaçtı', 'bad'); st.owl.oops(); }
    this.hud();
  }
  private mark(x: HitInfo): void {
    const g = this.info!.targets.find((t) => t.id === x.id);
    if (!g || !isLasting(g.kind)) return;
    const c = posAt(g, x.t);
    this.card.add((x.x - c.x) / g.r, (x.y - c.y) / g.r, x.seat === this.me);
  }

  private emoteUi(): HTMLElement[] {
    const list = h('div', { class: 'emolist', hidden: true }, ...EMOTES.map((t, i) => btn(t, () => { net.send({ k: 'emote', i }); sfx.click(); list.hidden = true; list.style.display = 'none'; }, 'small')));
    list.style.display = 'none';
    const b = btn(icon(IC.chat, '#3b2a4a', '#fff', 1.1), () => { sfx.click(); list.style.display = list.style.display === 'none' ? '' : 'none'; list.hidden = false; }, 'sq emo', { title: 'Hazır mesajlar' });
    const out = btn(icon(IC.home, '#3b2a4a', '#fff', 0.95), () => this.confirmLeave(), 'sq tr', { title: 'Maçtan çık' });
    return [out, b, list];
  }
  private emote(seat: number, i: number): void {
    const s = this.spot(seat), left = s === 0;
    document.querySelector(`.talk${s}`)?.remove();
    const b = h('div', { class: `bubble talk${s}`, style: `${left ? 'left:14%' : 'right:14%'};top:46%` }, EMOTES[i] ?? '');
    app.ui.append(b); sfx.talk();
    setTimeout(() => b.remove(), 2400);
  }
  private confirmLeave(): void {
    if (document.querySelector('.ask')) return;
    sfx.click();
    const live = this.room?.phase !== 'end';
    const box = h('div', { class: 'panel center ask', style: 'width:20rem;text-align:center' }, h('h2', {}, 'Çıkılsın mı?'), live ? 'Maçtan çıkarsan kaybedersin.' : '', h('div', { class: 'row' }, btn('Kal', () => box.remove(), 'mint grow'), btn('Çık', () => this.quit(), 'grow')));
    app.ui.append(box);
  }

  private between(m: MatchView): void {
    app.shooter.enabled = false;
    const st = app.stage, won = m.last === this.me;
    const [t, s] = m.last < 0 ? ['Berabere!', 'Bu raund kimseye yazılmadı'] : won ? ['Raund senin!', 'Güzel atıştı'] : ['Raund rakibin', 'Sıradaki senin olsun'];
    const next = m.round >= 2 && m.wins[0] === m.wins[1];
    const b = h('div', { class: 'banner' }, h('b', {}, t), h('span', {}, next ? 'Eşitlik! Sırada altın ok var' : s));
    app.ui.append(b);
    st.archers[0]?.set(m.last < 0 ? 'idle' : won ? 'cheer' : 'sad'); st.archers[1]?.set(m.last < 0 ? 'idle' : won ? 'sad' : 'cheer');
    if (m.last < 0) sfx.hoot(); else if (won) { sfx.win(); st.owl.joy(2); } else sfx.lose();
  }
  private end(m: MatchView): void {
    const st = app.stage, won = m.winner === this.me, r = this.room!;
    app.shooter.enabled = false;
    if (this.started === m.id) { this.started = ''; site.gameOver(); }
    st.setTargets([]); this.dress();
    st.setCam('versus', true);
    st.archers[0]?.set(won ? 'cheer' : 'sad'); st.archers[1]?.set(won ? 'sad' : 'cheer');
    if (won) { sfx.win(); st.owl.joy(3); for (const k of [0, 700, 1500]) setTimeout(() => { if (this.view === `e${m.id}`) st.bursts.confetti(new Vector3(-0.95, 1.4, -4)); }, k); } else sfx.lose();
    this.el = {};
    const foe = 1 - this.me;
    const why = m.fled >= 0 ? (m.fled === this.me ? 'Maçtan ayrıldın' : 'Rakibin maçtan kaçtı') : `Raundlar ${m.wins[this.me]} - ${m.wins[foe]}`;
    this.el.btns = h('div', { class: 'row', style: 'left:50%;bottom:1rem;translate:-50% 0' });
    app.show(
      h('div', { class: 'banner', style: 'top:19%' }, h('b', {}, won ? 'Kazandın!' : 'Kaybettin'), h('span', {}, why)),
      h('div', { class: 'vs' }, h('div', { class: 'box tag l', style: 'bottom:20%' }, r.seats[this.me]?.name ?? net.name), h('div', { class: 'box tag rr', style: 'bottom:20%' }, r.seats[foe]?.name ?? 'Ayrıldı')),
      this.el.btns);
    this.endButtons();
  }
  private endButtons(): void {
    const r = this.room!, me = r.seats[this.me], foe = r.seats[1 - this.me];
    this.el.btns?.replaceChildren(
      me?.again ? h('div', { class: 'box' }, 'Rakip bekleniyor…') : btn([icon(IC.retry, '#fff'), foe ? (foe.again ? 'Rakip hazır, tekrar!' : 'Tekrar oyna') : 'Yeni rakip'], () => { sfx.click(); net.send({ k: 'again' }); }, 'pink'),
      btn('Menü', () => this.quit()));
  }

  update(dt: number): void {
    const r = this.room, now = net.now(), st = app.stage;
    if (!r) { this.time += dt; return; }
    if (r.phase === 'wait' && this.el.wait) setText(this.el.wait, String(Math.max(0, Math.ceil((r.until - now) / 1000))));
    const m = r.match, info = this.info;
    if (!m || !info || !this.el.duel) { this.time += dt; return; }
    // Raund saati sunucudan gelir; ölçüm düzeltmesi görüntüyü zıplatmasın diye yumuşak izlenir
    const want = (now - m.start) / 1000;
    this.time = Math.abs(want - this.time) > 0.25 ? want : this.time + dt + (want - this.time - dt) * 0.1;
    const t = this.time, left = Math.ceil(info.time - Math.max(0, t));
    if (r.phase === 'ready' || r.phase === 'play') {
      setText(this.el.clock!, String(Math.max(0, left)));
      this.el.clock!.classList.toggle('hurry', r.phase === 'play' && left <= 5);
      const n = Math.ceil(-t);
      if (n !== this.tick && n <= 3 && n >= 0) {
        this.tick = n;
        this.el.count!.replaceWith((this.el.count = h('div', { class: 'count' }, n ? String(n) : 'At!')));
        if (n) sfx.tick(); else { sfx.go(); const c = this.el.count; setTimeout(() => c.remove(), 600); }
      }
      if (r.phase === 'play' && left <= 5 && left > 0 && this.tick !== -10 - left) { this.tick = -10 - left; sfx.tick(); }
    }
    // Rakibin nişanı
    const a = st.archers[1];
    if (a && a.mood === 'aim') {
      const k = Math.min(1, dt * 10), fresh = performance.now() - this.foe.at < 700;
      a.yaw += ((fresh ? this.foe.y : 0) - a.yaw) * k; a.pitch += ((fresh ? this.foe.p : 0.05) - a.pitch) * k;
      a.draw += ((fresh ? this.foe.d : 0) - a.draw) * k;
      a.loaded = true;
    }
    this.aimIn -= dt;
    if (r.phase === 'play' && this.aimIn <= 0) { this.aimIn = 0.12; if (app.shooter.drawing) net.send({ k: 'aim', y: st.aim.yaw, p: st.aim.pitch, d: app.shooter.power }); }
    let best = Infinity;
    for (const g of info.targets) {
      if (!this.alive(g.id, t)) continue;
      const p = posAt(g, t);
      if (!p.on) continue;
      const d = Math.hypot(Math.atan2(p.x, -p.z) - st.aim.yaw, Math.atan2(p.y - 1.7, -p.z) - st.aim.pitch);
      if (d < best) { best = d; app.shooter.distance = -p.z; }
    }
  }
}
