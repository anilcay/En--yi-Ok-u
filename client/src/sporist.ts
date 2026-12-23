/**
 * Sporist sitesiyle konuşan TEK istemci dosyası. SDK yoksa (kendi klasöründe) deneme değerleriyle çalışır.
 *
 * DİKKAT, VARSAYIM: Bu dosya yazılırken sporist-sdk.js elde yoktu. ready, getTicket, getRoom, setRoom,
 * getServer, gameStart, gameOver, save ve load adları kural dosyasından alındı. Oyuncu adı ve davet
 * bağlantısının çağrı adları tahmindir (`player`, `inviteUrl`). Bkz. docs/SPORIST-DEVIR.md
 */
type Fn = (...a: unknown[]) => unknown;
const sdk = (window as unknown as { Sporist?: Record<string, unknown> }).Sporist;
const call = async (names: string[], ...args: unknown[]): Promise<unknown> => {
  for (const n of names) {
    const f = sdk?.[n];
    if (typeof f === 'function') { try { return await (f as Fn).apply(sdk, args); } catch (e) { console.warn(`Sporist.${n}`, e); return undefined; } }
  }
  return undefined;
};
export const onSite = !!sdk;
const KEY = 'en-iyi-okcu';

// --- SDK yokken kullanılan deneme kimliği: her sekme ayrı oyuncu olur
function devId(): { id: string; name: string } {
  let v = sessionStorage.getItem(`${KEY}-dev`);
  if (!v) { const n = Math.floor(Math.random() * 900 + 100); v = JSON.stringify({ id: `d${Date.now().toString(36)}${n}`, name: `Okçu ${n}` }); sessionStorage.setItem(`${KEY}-dev`, v); }
  return JSON.parse(v) as { id: string; name: string };
}
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

export const site = {
  ready: () => void call(['ready']),
  async ticket(): Promise<string | null> { return sdk ? text(await call(['getTicket'])) : `dev:${devId().id}:${devId().name}`; },
  async name(): Promise<string> {
    if (!sdk) return devId().name;
    const p = await call(['getPlayer', 'getUser']);
    return text(p) ?? text((p as { name?: unknown } | null)?.name) ?? 'Okçu';
  },
  async room(): Promise<string | null> { return sdk ? text(await call(['getRoom'])) : new URLSearchParams(location.hash.slice(1)).get('oda'); },
  setRoom(code: string | null): void {
    if (sdk) void call(['setRoom'], code);
    else history.replaceState(null, '', code ? `#oda=${code}` : location.pathname + location.search);
  },
  async server(): Promise<string> {
    const s = sdk ? text(await call(['getServer'])) : null;
    const u = new URL(s ?? '/ws', location.href);
    if (u.protocol.startsWith('http')) u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return u.href;
  },
  async invite(code: string): Promise<string> {
    if (!sdk) return `${location.origin}${location.pathname}#oda=${code}`;
    return text(await call(['getInviteUrl', 'getInviteLink', 'inviteUrl'], code)) ?? '';
  },
  gameStart: () => void call(['gameStart']),
  gameOver: () => void call(['gameOver']),
  async load(): Promise<unknown> {
    const v = await call(['load']);
    if (v && typeof v === 'object') return v;
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
  },
  save(v: object): void {
    void call(['save'], v);
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* gizli pencere */ }
  },
};
