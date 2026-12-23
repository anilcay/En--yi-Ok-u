/** Oyun ile maç sunucusu arasındaki mesajlar (JSON). */
import type { RoundType } from './duel.ts';
import type { Grade } from './meter.ts';

export const CHAR_COUNT = 4;
export const BOW_COUNT = 4;
export const EMOTES = ['Merhaba!', 'Güzel atış!', 'Eyvah!', 'Bol şans!', 'Az kaldı!', 'Tebrikler!'];
export const QUICK_WAIT = 20; // sn, hızlı maçta rakip bekleme
export const RETURN_TIME = 25; // sn, kopan oyuncunun dönme süresi

export type Phase = 'wait' | 'intro' | 'ready' | 'play' | 'between' | 'end';
export interface Seat {
  id: string; name: string; char: number; bow: number;
  bot: boolean; online: boolean; again: boolean;
}
export interface HitInfo { seat: number; n: number; id: number; pts: number; off: number; x: number; y: number; t: number }
export interface MatchView {
  id: string;
  round: number;
  type: RoundType;
  seed: number;
  /** Raundun başladığı an (sunucu saati, ms) */
  start: number;
  wins: [number, number];
  score: [number, number];
  shots: [number, number];
  popped: number[];
  hits: HitInfo[];
  /** Son raundun kazananı: 0, 1 ya da berabere -1 */
  last: number;
  winner: number;
  fled: number;
}
export interface RoomView {
  code: string;
  quick: boolean;
  title: string;
  owner: string;
  seats: (Seat | null)[];
  phase: Phase;
  /** Aşamanın biteceği an (sunucu saati, ms), yoksa 0 */
  until: number;
  match: MatchView | null;
}

export type ToServer =
  | { k: 'hello'; ticket: string; /** misafirin geri dönüş anahtarı */ guest: string; char: number; bow: number }
  | { k: 'quick' } | { k: 'create' } | { k: 'join'; code: string } | { k: 'leave' }
  | { k: 'start' } | { k: 'bot' } | { k: 'again' }
  | { k: 'aim'; y: number; p: number; d: number }
  | { k: 'shot'; n: number; y: number; p: number; /** yayın gerili tutulduğu süre */ h: number; t: number }
  | { k: 'emote'; i: number }
  | { k: 'ping'; c: number };

export type ToClient =
  | { k: 'welcome'; id: string; name: string; now: number }
  | { k: 'room'; now: number; room: RoomView }
  | { k: 'left' }
  | { k: 'error'; code: string; text: string }
  | { k: 'aim'; s: number; y: number; p: number; d: number }
  | { k: 'shot'; s: number; n: number; y: number; p: number; w: number; t: number; g: Grade }
  | { k: 'hit'; h: HitInfo; score: [number, number] }
  | { k: 'deny'; n: number }
  | { k: 'emote'; s: number; i: number }
  | { k: 'pong'; c: number; now: number };
