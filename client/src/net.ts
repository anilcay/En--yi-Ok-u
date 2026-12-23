import type { ToClient, ToServer } from '../../shared/protocol.ts';
import { site } from './sporist.ts';
import { store } from './store.ts';

export type NetState = 'off' | 'connecting' | 'on' | 'retry' | 'replaced' | 'refused';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Maç sunucusuna bağlantı. Kopunca kendi kendine, her seferinde yeni kimlikle geri bağlanır. */
class Net {
  state: NetState = 'off';
  id = '';
  name = '';
  ping = 0;
  onState: (s: NetState) => void = () => {};
  onMessage: (m: ToClient) => void = () => {};
  private ws: WebSocket | null = null;
  private want = false;
  private run = 0;
  private offset = 0;
  private bestRtt = Infinity;
  private timer = 0;

  /** Sunucu saati (ms) */
  now(): number { return Date.now() + this.offset; }
  private set(s: NetState): void { if (s !== this.state) { this.state = s; this.onState(s); } }

  open(): void { if (this.want) return; this.want = true; void this.loop(++this.run); }
  close(): void {
    this.want = false; this.run++;
    clearInterval(this.timer);
    this.ws?.close(); this.ws = null;
    this.set('off');
  }
  send(m: ToServer): void { if (this.state === 'on' && this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  private async loop(run: number): Promise<void> {
    let fails = 0, refused = 0;
    this.set('connecting');
    while (this.want && run === this.run) {
      const ticket = await site.ticket().catch(() => null);
      if (run !== this.run) return;
      if (!ticket) { await sleep(1500); continue; }
      const url = await site.server();
      const code = await this.session(url, ticket, run, () => { fails = 0; refused = 0; });
      if (run !== this.run) return;
      if (code === 4009) { this.want = false; this.set('replaced'); return; }
      if (code === 4003 && ++refused >= 3) { this.want = false; this.set('refused'); return; }
      this.set('retry');
      await sleep(Math.min(5000, 400 * 2 ** fails++) + Math.random() * 200);
    }
  }
  private session(url: string, ticket: string, run: number, ok: () => void): Promise<number> {
    return new Promise((done) => {
      let ws: WebSocket;
      try { ws = new WebSocket(url); } catch { done(0); return; }
      this.ws = ws;
      const giveUp = setTimeout(() => { if (this.state !== 'on') ws.close(); }, 9000);
      ws.onopen = () => ws.send(JSON.stringify({ k: 'hello', ticket, guest: site.guestKey(), char: store.char, bow: store.bow } satisfies ToServer));
      ws.onmessage = (e) => {
        if (run !== this.run) return;
        const m = JSON.parse(String(e.data)) as ToClient;
        if (m.k === 'welcome') {
          ok(); this.id = m.id; this.name = m.name; this.bestRtt = Infinity; this.offset = m.now - Date.now();
          this.set('on');
          let n = 0;
          clearInterval(this.timer);
          const beat = () => { this.send({ k: 'ping', c: performance.now() }); if (++n === 5) { clearInterval(this.timer); this.timer = window.setInterval(beat, 4000); } };
          this.timer = window.setInterval(beat, 250);
        }
        if (m.k === 'pong') {
          const rtt = performance.now() - m.c;
          this.ping = rtt;
          // En kısa yolculuk en doğru saati verir; eski ölçüm yavaşça bayatlar
          this.bestRtt += 2;
          if (rtt <= this.bestRtt) { this.bestRtt = rtt; this.offset = m.now + rtt / 2 - Date.now(); }
          return;
        }
        this.onMessage(m);
      };
      ws.onclose = (e) => { clearTimeout(giveUp); clearInterval(this.timer); if (this.ws === ws) this.ws = null; done(e.code); };
      ws.onerror = () => {};
    });
  }
}
export const net = new Net();
