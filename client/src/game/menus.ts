import { app, stars, type Mode } from '../app.ts';
import { music, sfx, unlock, volume } from '../engine/audio.ts';
import { store } from '../store.ts';
import { btn, h, icon, IC } from '../ui/dom.ts';
import { BOWS, CHARS, LEVELS, WORLDS } from '../../../shared/levels.ts';
import { Online } from './online.ts';
import { Solo } from './solo.ts';

const LINES = ['Bugün hedefi ortadan vuracağım!', 'Yayım hazır, sen hazır mısın?', 'Rüzgâr bugün pek yaramaz.', 'Pofuduk yine uyukluyor...', 'Önce derin bir nefes al.', 'Bir düello var mı?'];

export class Menu implements Mode {
  time = 0;
  scale = 1;
  private next = 7;
  update(dt: number): void {
    this.time += dt; this.next -= dt;
    const a = app.stage.archers[0];
    if (this.next < 0 && a) { this.next = 6 + Math.random() * 5; if (Math.random() < 0.6) a.set('wave'); else app.stage.owl.joy(); }
  }
  private scene(world: number, cut: boolean): void {
    const st = app.stage;
    app.shooter.enabled = false;
    if (!cut && st.world.index === world && st.mode === 'menu') return;
    st.setWorld(world); st.placeOwl(false); st.world.wind = 1;
    st.setTargets([]);
    st.clearArcher(1);
    st.setArcher(0, store.char, store.bow).set('wave');
    st.setCam('menu', true);
  }
  static readonly it = new Menu();
  static open(at: 'menu' | 'levels' = 'menu'): void { app.to(Menu.it); if (at === 'levels') Menu.it.levels(); else Menu.it.home(); }

  home(): void {
    this.scene(0, true);
    music('menu');
    const go = (f: () => void) => () => { unlock(); sfx.click(); f(); };
    const n = store.stars.findIndex((s) => !s);
    app.show(
      h('div', { class: 'menu' },
        h('div', { class: 'logo' }, h('span', {}, 'En iyi'), h('b', {}, 'Okçu')),
        btn([icon(IC.bolt, '#fff'), 'Hızlı Maç', h('span', { class: 'end' }, '2 kişi')], go(() => Online.start('quick')), 'pink'),
        btn([icon(IC.duo, '#fff'), 'Arkadaşınla Oyna'], go(() => this.friend()), 'sky'),
        btn([icon(IC.flag, '#3b2a4a'), 'Bölümler', h('span', { class: 'end' }, icon(IC.star, '#fff'), `${store.total}/72`)], go(() => this.levels()), 'sun'),
        btn([icon(IC.bow, '#ff5d86', '#b9a'), 'Okçular'], go(() => this.pick()))),
      btn(icon(IC.gear, '#3b2a4a', '#fff', 1.1), go(() => this.settings()), 'sq tr', { title: 'Ayarlar' }),
      h('div', { class: 'bubble', style: 'left:12%;top:9%' }, n === 0 ? 'Merhaba! İlk bölümle başlayalım mı?' : LINES[Math.floor(Math.random() * LINES.length)]!));
  }

  levels(world = -1): void {
    this.scene(Math.max(0, app.stage.world.index), app.stage.mode !== 'menu');
    const first = store.stars.findIndex((s) => !s), cur = first < 0 ? LEVELS.length : first;
    const w = world >= 0 ? world : Math.min(3, Math.floor(Math.min(cur, 23) / 6));
    if (app.stage.world.index !== w) this.scene(w, true);
    app.show(h('div', { class: 'shade' }), h('div', { class: 'panel center levels' },
      h('div', { class: 'row' }, h('h2', { class: 'grow' }, 'Bölümler'), h('b', { class: 'row', style: 'gap:.3rem' }, icon(IC.star, '#ffb41f'), `${store.total}/72`), btn('Geri', () => { sfx.back(); this.home(); }, 'small')),
      h('div', { class: 'tabs' }, ...WORLDS.map((x, i) => btn(x.name, () => { sfx.click(); this.levels(i); }, i === w ? 'sun' : ''))),
      h('div', { class: 'grid' }, ...LEVELS.filter((l) => l.world === w).map((l) => {
        const open = l.id <= cur;
        return btn([h('span', { class: 'no' }, open ? String((l.id % 6) + 1) : icon(IC.lock, '#b9a9c0', '#fff', 0.8)), h('span', { class: 'nm' }, l.name), stars(store.stars[l.id]!)],
          () => { unlock(); sfx.click(); app.to(() => new Solo(l.id, (to) => Menu.open(to === 'levels' ? 'levels' : 'menu'))); }, `lv${l.id === cur ? ' next' : ''}`, { disabled: !open });
      }))));
  }

  pick(): void {
    const st = app.stage;
    st.setCam('pick');
    const total = store.total;
    const draw = (): void => {
      const c = CHARS[store.char]!;
      const card = (on: boolean, need: number, kid: Node, name: string, f: () => void) => btn([kid, need > total ? h('span', { class: 'need' }, icon(IC.star, '#ffb41f'), String(need)) : name],
        () => { if (need > total) { sfx.back(); app.toast(`${need} yıldızla açılır`); return; } sfx.click(); f(); store.save(); st.setArcher(0, store.char, store.bow).set('wave'); st.setCam('pick'); draw(); }, `card${on ? ' on' : ''}${need > total ? ' locked' : ''}`);
      app.show(h('div', { class: 'panel pick' },
        h('div', { class: 'row' }, h('h2', { class: 'grow' }, c.name), btn('Tamam', () => { sfx.back(); this.home(); }, 'small mint')),
        h('div', { class: 'muted' }, c.line),
        h('div', { class: 'cards' }, ...CHARS.map((x, i) => card(i === store.char, x.stars, app.face(i), x.name, () => { store.char = i; }))),
        h('div', {}, 'Yay'),
        h('div', { class: 'cards' }, ...BOWS.map((x, i) => card(i === store.bow, x.stars, h('span', { style: 'font-size:2.2rem' }, icon(IC.bow, ['#b9764a', '#ff8fb1', '#5cb8f2', '#6b4fc0'][i]!, '#cbb')), x.name.replace(' Yayı', '').replace(' Yay', ''), () => { store.bow = i; }))),
        h('div', { class: 'muted', style: 'font-size:.9rem' }, 'Görünüş değişir, güç değişmez.')));
    };
    draw();
  }

  settings(): void {
    const slide = (name: string, v: number, lo: number, hi: number, f: (n: number) => void) => {
      const i = h('input', { type: 'range', min: lo, max: hi, step: 0.05, 'aria-label': name });
      i.value = String(v);
      i.addEventListener('input', () => { f(Number(i.value)); volume(store.music, store.sfx); });
      i.addEventListener('change', () => { store.save(); sfx.good(); });
      return h('label', { class: 'row' }, h('span', { style: 'width:8.5rem' }, name), i);
    };
    const slow = btn('', () => { store.slow = !store.slow; store.save(); sfx.click(); lab(); }, 'small');
    const lab = () => { slow.textContent = store.slow ? 'Açık' : 'Kapalı'; };
    lab();
    const close = () => { sfx.back(); this.home(); };
    app.show(h('div', { class: 'shade' }), h('div', { class: 'panel center', style: 'width:26rem' },
      h('div', { class: 'row' }, h('h2', { class: 'grow' }, 'Ayarlar'), btn('Tamam', close, 'small mint')),
      slide('Müzik', store.music, 0, 1, (n) => { store.music = n; }), slide('Ses', store.sfx, 0, 1, (n) => { store.sfx = n; }), slide('Nişan hızı', store.sens, 0.4, 2, (n) => { store.sens = n; }),
      h('div', { class: 'row' }, h('span', { class: 'grow' }, 'Ağır çekim'), slow)));
  }

  friend(): void {
    const inp = h('input', { maxlength: 5, placeholder: 'KOD', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Oda kodu', style: 'letter-spacing:.15em' });
    inp.addEventListener('input', () => { inp.value = inp.value.toLocaleUpperCase('en').replace(/[^A-Z0-9]/g, ''); });
    const join = () => { if (inp.value.length < 5) { app.toast('Kod 5 karakter'); return; } sfx.click(); Online.start('join', inp.value); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    app.show(h('div', { class: 'panel result' },
      h('div', { class: 'row' }, h('h2', { class: 'grow', style: 'text-align:left' }, 'Arkadaşınla Oyna'), btn('Geri', () => { sfx.back(); this.home(); }, 'small')),
      btn('Oda kur', () => { sfx.click(); Online.start('create'); }, 'pink'),
      h('div', { class: 'muted' }, 'ya da arkadaşının kodunu yaz'), inp, btn('Odaya gir', join, 'sky')));
  }
}
