import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, type Mode } from '../client/src/app.ts';

/** Bölüm gibi davranır: kurulurken atışı açar, ayrılırken kapatır. */
const level = (gun: { on: boolean }): Mode => { gun.on = true; return { time: 0, scale: 1, update() {}, leave() { gun.on = false; } }; };

test('bölümden bölüme geçince atış açık kalır', () => {
  const gun = { on: false };
  for (let i = 0; i < 3; i++) { app.to(() => level(gun)); assert.equal(gun.on, true, `${i + 1}. bölüm`); }
  const same = app.mode!;
  app.to(same); // aynı kipe geçmek onu kapatmaz
  assert.equal(gun.on, true);
  app.mode = null;
});
