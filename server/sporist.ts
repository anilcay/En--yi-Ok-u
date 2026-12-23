/**
 * Sporist sitesiyle konuşan TEK sunucu dosyası: oyuncu kimliğini doğrular, maç sonucunu bildirir.
 *
 * DİKKAT, VARSAYIM: Bu dosya yazılırken docs/mac-sunucusu.md elde yoktu. Kimliğin ve sonucun
 * biçimi aşağıdaki iki işlevde tahmindir. Belge gelince yalnızca `verifyTicket` ve `resultBody`
 * (ile `signature`) düzeltilir, oyunun geri kalanı değişmez. Bkz. docs/SPORIST-DEVIR.md
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface Who { id: string; name: string }
export interface Result {
  match: string;
  quick: boolean;
  ranked: boolean;
  startedAt: number;
  endedAt: number;
  /** İki taraf. Botun kimliği yoktur. */
  sides: { id: string | null; name: string; bot: boolean; score: number; rounds: number; fled: boolean }[];
  winner: 0 | 1;
}

const mac = (secret: string, s: string) => createHmac('sha256', secret).update(s).digest('base64url');

/** VARSAYIM: base64url(JSON {id, name, game, exp}) + "." + HMAC-SHA256. `exp` saniye. */
export function verifyTicket(raw: unknown, secret: string, game: string, now = Date.now()): Who | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  const [body, sig, extra] = raw.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const good = Buffer.from(mac(secret, body)), got = Buffer.from(sig);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (p.game !== game || typeof p.exp !== 'number' || p.exp * 1000 < now) return null;
    return clean(p.id, p.name);
  } catch { return null; }
}
/** Yalnızca DEV=1 iken: "dev:<kimlik>:<ad>" */
export function devTicket(raw: unknown): Who | null {
  if (typeof raw !== 'string') return null;
  const m = /^dev:([\w-]{1,40}):(.{1,40})$/u.exec(raw);
  return m ? clean(m[1], m[2]) : null;
}
function clean(id: unknown, name: unknown): Who | null {
  if ((typeof id !== 'string' && typeof id !== 'number') || typeof name !== 'string') return null;
  const n = name.replace(/[\p{C}<>]/gu, '').trim().slice(0, 20);
  return String(id) && n ? { id: String(id).slice(0, 64), name: n } : null;
}

/** VARSAYIM: siteye giden gövde. `quick` ve `ranked` zorunlu alanlardır. */
export function resultBody(game: string, r: Result): Record<string, unknown> {
  return {
    game, matchId: r.match, quick: r.quick, ranked: r.ranked,
    startedAt: new Date(r.startedAt).toISOString(), endedAt: new Date(r.endedAt).toISOString(),
    teams: r.sides.map((s, i) => ({
      score: s.rounds, points: s.score, winner: i === r.winner,
      players: [s.bot ? { bot: true, name: s.name } : { id: s.id, fled: s.fled }],
    })),
  };
}
export const signature = (secret: string, body: string) => mac(secret, body);

const WAITS = [2, 5, 10, 30, 60, 120, 300, 600, 1200, 1800]; // saniye
/** Site cevap vermezse aynı maç kimliğiyle yeniden dener. */
export class Reporter {
  constructor(private readonly url: string, private readonly secret: string, private readonly game: string, private readonly scale = 1) {}
  send(r: Result, attempt = 0): void {
    if (!this.url) return;
    const body = JSON.stringify(resultBody(this.game, r));
    fetch(this.url, {
      method: 'POST', body, signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/json', 'x-signature': signature(this.secret, body) },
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
