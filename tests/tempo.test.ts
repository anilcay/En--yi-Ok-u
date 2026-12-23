import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pace } from '../client/src/engine/pace.ts';

/** `ms(hafif)` kare süresiyle `sec` saniye oynatır, görünüm değişikliklerini döndürür. */
const run = (ms: (light: boolean, t: number) => number, sec = 30) => {
  const log: boolean[] = []; let light = false;
  const p = new Pace((on) => { light = on; log.push(on); });
  for (let t = 0; t < sec * 1000;) { const d = ms(light, t); p.tick(d); t += d; }
  return log;
};
test('hafif görünüm: yalnızca takılınca açılır, işe yaramazsa geri döner', () => {
  assert.deepEqual(run(() => 16.7), []);
  assert.deepEqual(run((_, t) => (t < 1500 ? 60 : 16.7)), []); // açılıştaki takılma sayılmaz
  assert.deepEqual(run((l) => (l ? 20 : 34)), [true]); // yavaş cihazda işe yarıyor, açık kalır
  assert.deepEqual(run(() => 33.3), [true, false]); // 30 kareye kilitli telefon, eski görünüme döner
});
