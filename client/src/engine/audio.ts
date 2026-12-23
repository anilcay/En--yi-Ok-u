/** Sesler ve bölüm müzikleri burada kodla üretilir. Menü ve düello müziği hazır dosyadır (bkz. FILES). */
type Wave = OscillatorType;
let ctx: AudioContext | null = null;
let mus: GainNode, fx: GainNode, noise: AudioBuffer;
const vol = { music: 0.6, sfx: 0.8 };

export function unlock(): void {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return; }
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    mus = ctx.createGain(); fx = ctx.createGain();
    mus.connect(out); fx.connect(out);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    volume(vol.music, vol.sfx);
    next = ctx.currentTime + 0.1;
    setInterval(schedule, 60);
    if (FILES[name]) void playFile(name);
  }
  if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
}
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) void ctx.suspend(); else { void ctx.resume(); next = Math.max(next, ctx.currentTime + 0.05); } });
export function volume(music: number, sfx: number): void {
  vol.music = music; vol.sfx = sfx;
  if (ctx) { mus.gain.value = music * 0.32; fx.gain.value = sfx * 0.75; }
}

function tone(f0: number, f1: number, dur: number, wave: Wave, v: number, at = 0, out: AudioNode = fx, attack = 0.004): void {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.02);
}
function hiss(dur: number, freq: number, q: number, v: number, at = 0, type: BiquadFilterType = 'bandpass', to = freq, out: AudioNode = fx): void {
  if (!ctx) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5, dur + 0.02);
}
export const sfx = {
  click: () => { tone(660, 880, 0.07, 'square', 0.12); },
  back: () => { tone(560, 380, 0.08, 'square', 0.12); },
  draw: () => { hiss(0.5, 500, 6, 0.10, 0, 'bandpass', 1100); tone(110, 190, 0.6, 'triangle', 0.14); },
  shoot: () => { tone(340, 90, 0.16, 'triangle', 0.5); tone(900, 200, 0.07, 'square', 0.09); hiss(0.22, 2600, 1.2, 0.22, 0.01, 'bandpass', 700); },
  ping: () => { tone(1480, 1480, 0.05, 'sine', 0.09); },
  green: () => { tone(1046, 1046, 0.1, 'square', 0.09, 0.02); tone(1568, 1568, 0.22, 'square', 0.1, 0.09); tone(3136, 3136, 0.2, 'sine', 0.06, 0.09); },
  sloppy: () => { tone(210, 130, 0.16, 'triangle', 0.22, 0.03); },
  thunk: () => { tone(190, 70, 0.13, 'triangle', 0.6); hiss(0.07, 900, 1, 0.35); },
  ground: () => { hiss(0.12, 420, 1, 0.3); },
  pop: () => { hiss(0.09, 1800, 0.8, 0.6); tone(700, 1500, 0.08, 'square', 0.12); },
  gong: () => { for (const [f, v] of [[196, 0.4], [294, 0.22], [415, 0.14], [587, 0.08]] as const) tone(f, f * 0.99, 1.9, 'sine', v); hiss(0.1, 700, 1, 0.2); },
  perfect: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.24, 'square', 0.11, i * 0.055)); },
  good: () => { tone(784, 784, 0.12, 'square', 0.1); tone(1046, 1046, 0.16, 'square', 0.1, 0.07); },
  miss: () => { tone(330, 220, 0.2, 'triangle', 0.25); },
  tick: () => { tone(880, 880, 0.08, 'square', 0.13); },
  go: () => { tone(1320, 1320, 0.32, 'square', 0.14); },
  star: (i: number) => { const f = [659, 784, 1046][i] ?? 1046; tone(f, f, 0.3, 'square', 0.14); tone(f * 2, f * 2, 0.3, 'triangle', 0.14, 0.03); },
  win: () => { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => { tone(f, f, i === 5 ? 0.6 : 0.16, 'square', 0.13, i * 0.12); tone(f / 2, f / 2, 0.18, 'triangle', 0.22, i * 0.12); }); },
  lose: () => { [523, 494, 440, 392].forEach((f, i) => tone(f, f * 0.98, 0.3, 'triangle', 0.25, i * 0.2)); },
  hoot: () => { tone(430, 390, 0.16, 'sine', 0.3, 0, fx, 0.03); tone(400, 330, 0.3, 'sine', 0.32, 0.22, fx, 0.04); },
  talk: () => { for (let i = 0; i < 4; i++) tone(520 + Math.random() * 240, 520, 0.05, 'square', 0.06, i * 0.07); },
  join: () => { tone(523, 523, 0.12, 'square', 0.12); tone(784, 784, 0.2, 'square', 0.12, 0.1); },
};

// --- müzik: 8 ölçülük döngüler. Sayılar gam basamağı (0 = ana ses), '.' uzatma/sus
interface Song { bpm: number; key: number; chords: number[]; a: string; b: string; lead: Wave; drums: 0 | 1 | 2 }
const MAJ = [0, 2, 4, 5, 7, 9, 11];
const SONGS: Record<string, Song> = {
  menu: { bpm: 104, key: 60, chords: [3, 4, 2, 5, 3, 4, 0, 0], drums: 1, lead: 'square',
    a: '7.98 7.5. 8.75 4... 9.87 6.5. 4.56 5... ', b: '7.98 7.5. 8.9b 9... c.b9 8.7. 7... .... ' },
  koy: { bpm: 96, key: 62, chords: [0, 5, 3, 4, 0, 5, 3, 4], drums: 1, lead: 'triangle',
    a: '4.57 9.7. 5.75 4.2. 3.57 5.3. 4.5. 4... ', b: '9.b9 7.5. 9.75 4.5. 7.53 5.7. 8.9. 7... ' },
  yayla: { bpm: 126, key: 65, chords: [0, 4, 5, 3, 0, 4, 3, 4], drums: 2, lead: 'square',
    a: '4.7. 9.87 8.4. 6... 5.79 7.5. 3.57 5... ', b: '9.b. c.b9 b.8. 6.4. 5.7. 9.75 8.9. 7... ' },
  kar: { bpm: 84, key: 67, chords: [5, 3, 0, 4, 5, 3, 4, 4], drums: 0, lead: 'sine',
    a: '9... 7.9. a... 7... 9... 7.4. 8... 6... ', b: 'c... b.9. a.9. 7... 8... 9.8. b... .... ' },
  fener: { bpm: 112, key: 57, chords: [5, 5, 3, 4, 5, 2, 3, 4], drums: 2, lead: 'square',
    a: '9.b9 7.9. 5.79 7... 3.57 5.7. 8.9. b... ', b: 'c.b9 b.9. 7.95 7... a.97 5.7. 8.6. 8... ' },
  duel: { bpm: 140, key: 64, chords: [5, 3, 4, 0, 5, 3, 4, 4], drums: 2, lead: 'square',
    a: '9.99 7.9. a.97 5... 8.88 6.8. 9.7. 4... ', b: 'c.cb 9.b. a.9a 7... 8.9b 8.6. b... b... ' },
};
let song: Song | null = null, step = 0, next = 0, name = '';
export function music(n: string): void {
  if (n === name) return;
  name = n; song = SONGS[n] ?? null; step = 0;
  stopFile();
  if (FILES[n]) void playFile(n);
  if (ctx) next = ctx.currentTime + 0.12;
}

// --- hazır müzik dosyaları. Giriş bir kez çalar, sonra from-to arası (tam ölçü) döner.
// Dosyanın sonunda döngü başının kopyası durur; mp3'ün başa eklediği sessizlik bu yüzden dönüşü bozmaz.
const FILES: Record<string, { from: number; to: number; gain: number }> = {
  menu: { from: 3.65498, to: 40.21798, gain: 1 },
  duel: { from: 5.07998, to: 63.75798, gain: 1 },
};
const loads = new Map<string, Promise<ArrayBuffer>>();
const failed = new Set<string>(); // inmeyen müziğin yerine kodla üretilen çalar
let playing: { src: AudioBufferSourceNode; g: GainNode } | null = null;
export function preload(n: string): Promise<ArrayBuffer> {
  let p = loads.get(n);
  if (!p) {
    p = fetch(`assets/muzik/${n}.mp3`).then((r) => { if (!r.ok) throw new Error(`müzik ${r.status}`); return r.arrayBuffer(); });
    p.catch(() => loads.delete(n)); // sonraki sefer yeniden dene
    loads.set(n, p);
  }
  return p;
}
function stopFile(): void {
  if (!ctx || !playing) return;
  const { src, g } = playing, t = ctx.currentTime;
  g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.35);
  src.stop(t + 0.4);
  playing = null;
}
async function playFile(n: string): Promise<void> {
  if (!ctx) { void preload(n).catch(() => {}); return; } // ilk dokunuşta unlock yeniden çağırır
  failed.delete(n);
  try {
    // Çözülmüş hâli çok yer tuttuğu için saklanmaz, yalnızca küçük dosya saklanır
    const buf = await ctx.decodeAudioData((await preload(n)).slice(0));
    if (name !== n || playing) return;
    const f = FILES[n]!, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; src.loopStart = f.from; src.loopEnd = f.to;
    g.gain.value = f.gain;
    src.connect(g).connect(mus);
    src.start();
    playing = { src, g };
  } catch (e) { console.warn('Müzik açılamadı, yedeği çalıyor', e); failed.add(n); }
}
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const deg = (key: number, d: number) => key + MAJ[((d % 7) + 7) % 7]! + 12 * Math.floor(d / 7);
function schedule(): void {
  if (!ctx || !song || ctx.state !== 'running' || vol.music === 0 || (FILES[name] && !failed.has(name))) { if (ctx) next = ctx.currentTime + 0.1; return; }
  const s = song, e = 60 / s.bpm / 2;
  while (next < ctx.currentTime + 0.2) {
    const at = Math.max(0, next - ctx.currentTime), i = step % 128;
    const line = (i < 64 ? s.a : s.b).replace(/ /g, ''), c = line[i % line.length] ?? '.';

    if (c !== '.') { const d = parseInt(c, 16); const f = hz(deg(s.key, d)); tone(f, f, e * 1.8, s.lead, s.lead === 'square' ? 0.13 : 0.34, at, mus, 0.01); tone(f * 2.003, f * 2.003, e, 'sine', 0.07, at, mus, 0.01); }
    const ch = s.chords[Math.floor(i / 8) % 8]!;
    if (i % 4 === 0) { const f = hz(deg(s.key - 24, ch + (i % 8 === 4 ? 4 : 0))); tone(f, f, e * 3, 'triangle', 0.5, at, mus, 0.01); }
    const arp = [0, 2, 4, 2][i % 4]!;
    { const f = hz(deg(s.key - 12, ch + arp)); tone(f, f, e * 0.9, s.drums ? 'square' : 'sine', s.drums ? 0.045 : 0.16, at, mus); }
    if (s.drums && i % 8 === 0) tone(130, 45, 0.12, 'sine', 0.7, at, mus);
    if (s.drums && i % 8 === 4) hiss(0.09, 1700, 0.7, 0.22, at, 'bandpass', 1500, mus);
    if (s.drums === 2) hiss(0.03, 7000, 1, i % 2 ? 0.05 : 0.09, at, 'highpass', 7000, mus);
    step++; next += e;
  }
}
