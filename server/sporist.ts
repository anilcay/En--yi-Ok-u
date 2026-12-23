/** Sporist sitesiyle konuşan TEK sunucu dosyası: oyuncu kimliğini doğrular, maç sonucunu bildirir. Biçimler: Sporist/docs/mac-sunucusu.md */
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

/** `id` oyun içindeki kimliktir ve rakibe de gider. `user` sitedeki üye numarasıdır, misafirde null. */
export interface Who { id: string; user: number | null; name: string }
export interface Result {
  match: string;
  quick: boolean;
  /** İki taraf da gerçek oyuncuysa true */
  ranked: boolean;
  startedAt: number;
  endedAt: number;
  sides: { user: number | null; bot: boolean; rounds: number; fled: boolean }[];
  winner: 0 | 1;
}

/**
 * base64url(JSON {game, id, name, exp}) + "." + base64url(HMAC-SHA256). `exp` milisaniye.
 * Misafirlerin numarası yoktur (id: null). Maça geri dönebilsinler diye oyunun sakladığı gizli `guest`
 * anahtarıyla tanınırlar; kimlik olarak anahtarın özeti kullanılır, çünkü kimliği rakip de görür.
 */
export function verifyTicket(raw: unknown, secret: string, game: string, guest?: unknown, now = Date.now()): Who | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  const [body, sig, extra] = raw.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const good = createHmac('sha256', secret).update(body).digest(), got = Buffer.from(sig, 'base64url');
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (p.game !== game || typeof p.exp !== 'number' || p.exp <= now) return null;
    if (p.id === null) {
      const key = typeof guest === 'string' && /^[\w-]{16,64}$/.test(guest) ? guest : randomUUID();
      return who(`m${createHash('sha256').update(key).digest('hex').slice(0, 24)}`, null, p.name);
    }
    return Number.isSafeInteger(p.id) && (p.id as number) > 0 ? who(`u${p.id as number}`, p.id as number, p.name) : null;
  } catch { return null; }
}
/** Yalnızca DEV=1 iken: "dev:<kimlik>:<ad>" */
export function devTicket(raw: unknown): Who | null {
  if (typeof raw !== 'string') return null;
  const m = /^dev:([\w-]{1,40}):(.{1,40})$/u.exec(raw);
  return m ? who(`d${m[1]}`, null, m[2]) : null;
}
function who(id: string, user: number | null, name: unknown): Who | null {
  if (typeof name !== 'string') return null;
  const n = name.replace(/[\p{C}<>]/gu, '').trim().slice(0, 20);
  return n ? { id, user, name: n } : null;
}

/** Siteye giden gövde. Botlar yazılmaz. */
export function resultBody(game: string, r: Result) {
  return {
    game,
    match: {
      id: r.match, startedAt: r.startedAt, endedAt: r.endedAt, score: r.sides.map((s) => s.rounds), ranked: r.ranked, quick: r.quick,
      players: r.sides.flatMap((s, team) => (s.bot ? [] : [{ user: s.user, team, won: team === r.winner, left: s.fled }])),
    },
  };
}

const WAITS = [2, 5, 10, 30, 60, 120, 300, 600, 1200, 1800]; // saniye
/** Site cevap vermezse aynı maç kimliğiyle yeniden dener. */
export class Reporter {
  constructor(private readonly url: string, private readonly secret: string, private readonly game: string, private readonly scale = 1) {}
  send(r: Result, attempt = 0): void {
    if (!this.url || !r.sides.some((s) => s.user)) return; // yalnız misafirlerin maçı bildirilmez
    fetch(this.url, {
      method: 'POST', body: JSON.stringify(resultBody(this.game, r)), signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.secret}` },
    }).then(async (res) => {
      await res.arrayBuffer().catch(() => {});
      if (res.ok) return;
      // 4xx: site isteği anlamadı, aynısını yollamak düzeltmez (429 ve 408 hariç)
      if (res.status < 500 && res.status !== 429 && res.status !== 408) { console.error(`[sonuç] ${r.match} reddedildi: ${res.status}`); return; }
      throw new Error(String(res.status));
    }).catch((e: Error) => {
      const w = WAITS[attempt];
      console.error(`[sonuç] ${r.match} gitmedi (${e.message})${w ? `, ${w} sn sonra yeniden` : ', vazgeçildi'}`);
      if (w) setTimeout(() => this.send(r, attempt + 1), w * 1000 * this.scale).unref();
    });
  }
}
