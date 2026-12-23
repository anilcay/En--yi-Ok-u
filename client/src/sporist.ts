/** Sporist sitesiyle konuşan TEK istemci dosyası. SDK (Sporist/public/sporist-sdk.js) yoksa deneme değerleriyle çalışır. */
interface Sdk {
  ready(): void; gameStart(): void; gameOver(): void; setRoom(code: string | null): void; save(data: unknown): void;
  getUser(): Promise<{ name: string; guest: boolean }>; getTicket(): Promise<string | null>; getServer(): Promise<string>;
  getRoom(): Promise<string | null>; getInviteLink(code: string): Promise<string>; load(): Promise<unknown>;
}
const sdk = (window as unknown as { Sporist?: Sdk }).Sporist;
const KEY = 'en-iyi-okcu';
const tab = {
  get(k: string): string | null { try { return sessionStorage.getItem(`${KEY}-${k}`); } catch { return null; } },
  set(k: string, v: string | null): void { try { if (v) sessionStorage.setItem(`${KEY}-${k}`, v); else sessionStorage.removeItem(`${KEY}-${k}`); } catch { /* gizli pencere */ } },
};
let guest = '';

// --- SDK yokken kullanılan deneme kimliği: her sekme ayrı oyuncu olur
function devId(): { id: string; name: string } {
  let v = sessionStorage.getItem(`${KEY}-dev`);
  if (!v) { const n = Math.floor(Math.random() * 900 + 100); v = JSON.stringify({ id: `d${Date.now().toString(36)}${n}`, name: `Okçu ${n}` }); sessionStorage.setItem(`${KEY}-dev`, v); }
  return JSON.parse(v) as { id: string; name: string };
}
export const site = {
  ready: () => sdk?.ready(),
  async ticket(): Promise<string | null> { return sdk ? sdk.getTicket() : `dev:${devId().id}:${devId().name}`; },
  /** Misafirin üye numarası yoktur; bağlantısı kopunca maçına bu anahtarla döner. Sekme kapanınca silinir. */
  guestKey(): string { guest ||= tab.get('misafir') ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); tab.set('misafir', guest); return guest; },
  /** Davet kodu ya da sayfa yenilenmeden önce oynanan hızlı maç */
  async room(): Promise<string | null> { return (sdk ? await sdk.getRoom() : new URLSearchParams(location.hash.slice(1)).get('oda')) || tab.get('hizli'); },
  /** Hızlı maçın kodu siteye verilmez: site onu davet bağlantısı olarak gösterirdi */
  setRoom(code: string | null, quick = false): void {
    tab.set('hizli', quick ? code : null);
    const shown = quick ? null : code;
    if (sdk) sdk.setRoom(shown);
    else history.replaceState(null, '', shown ? `#oda=${shown}` : location.pathname + location.search);
  },
  async server(): Promise<string> {
    const u = new URL(sdk ? await sdk.getServer() : '/ws', location.href);
    if (u.protocol.startsWith('http')) u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return u.href;
  },
  async invite(code: string): Promise<string> { return sdk ? sdk.getInviteLink(code) : `${location.origin}${location.pathname}#oda=${code}`; },
  gameStart: () => sdk?.gameStart(),
  gameOver: () => sdk?.gameOver(),
  // Sitede kayıt yalnızca siteden okunur: aynı tarayıcıyı kullanan başka üyenin ilerlemesi karışmasın
  async load(): Promise<unknown> {
    if (sdk) return sdk.load();
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
  },
  save(v: object): void {
    if (sdk) { sdk.save(v); return; }
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* gizli pencere */ }
  },
};
