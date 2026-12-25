import test from 'node:test';
import assert from 'node:assert/strict';
import { START, fresh, parseCents, trade, total, record, dayBase, marketHours, stockLive, drift } from './engine.js';

const T = 1e12, buy = (s, o) => trade(s, { sym: 'AAPL', side: 'buy', price: 100, time: T, sim: false, ...o });
const sell = (s, o) => buy(s, { side: 'sell', ...o });

test('amounts', () => {
  for (const [text, cents] of [['100', 10000], ['$1,000.50', 100050], ['10,50', 1050], ['64,000', 6400000], ['.5', 50], ['0.29', 29]])
    assert.equal(parseCents(text), cents, text);
  for (const bad of ['', '.', '-5', '1e3', '1.234', 'abc', '1,2,3']) assert.ok(Number.isNaN(parseCents(bad)), bad);
});

test('buying and selling keeps the money straight', () => {
  let s = buy(fresh(), { cents: 100000 });
  assert.equal(s.cash, START - 100000);
  assert.equal(total(s, () => 100), START);
  s = buy(s, { cents: 100000, price: 200 });
  assert.deepEqual(s.pos.AAPL, { qty: 15, cost: 200000 });
  s = sell(s, { cents: 100000, price: 200 });
  assert.equal(s.trades[0].gain, 33333);
  s = sell(s, { all: true, price: 200 });
  assert.equal(s.pos.AAPL, undefined);
  assert.equal(s.cash, START + 100000);
  assert.equal(s.trades.reduce((n, t) => n + (t.gain ?? 0), 0), 100000);
});

test('refuses bad trades without changing anything', () => {
  const s = buy(fresh(), { cents: START });
  assert.equal(s.cash, 0);
  assert.throws(() => buy(s, { cents: 1 }), /more than the cash/);
  assert.throws(() => sell(s, { cents: START + 1 }), /more AAPL than you own/);
  assert.throws(() => sell(fresh(), { all: true }), /don't own/);
  for (const cents of [0, -5, NaN, 1.5]) assert.throws(() => buy(fresh(), { cents }), /Enter an amount/);
  assert.throws(() => buy(fresh(), { cents: 100, price: 0 }), /no price/);
});

test('history stays small and keeps the newest point', () => {
  let h = [];
  for (let t = T; t < T + 40 * 864e5; t += 3e5) h = record(h, t, t);
  assert.ok(h.length < 520, String(h.length));
  assert.equal(h.at(-1)[1], T + 40 * 864e5 - 3e5);
  assert.ok(h.every((p, i) => !i || p[0] > h[i - 1][0]));
  assert.equal(dayBase([[1, 10], [5, 20], [9, 30]], 9), 20);
  assert.equal(dayBase([], 9), START);
});

test('market hours, holidays and early closes', () => {
  const at = iso => +new Date(iso);
  assert.ok(marketHours(at('2026-12-23T14:30:00Z')));
  assert.ok(!marketHours(at('2026-12-23T14:29:00Z')));
  assert.ok(!marketHours(at('2026-12-23T21:00:00Z')));
  assert.ok(marketHours(at('2026-07-01T13:30:00Z')), 'summer time');
  assert.ok(!marketHours(at('2026-12-26T16:00:00Z')), 'Saturday');
  const noon = at('2026-12-25T17:00:00Z');
  assert.ok(!stockLive({ t: at('2026-12-24T18:00:00Z'), at: noon }, noon), 'Christmas');
  assert.ok(stockLive({ t: noon - 1000, at: noon }, noon));
  assert.ok(!stockLive({ t: noon - 1000, at: noon - 2e5 }, noon), 'connection lost');
});

test('simulated prices wander but stay near the real one', () => {
  let p = 100, seed = 7;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 50000; i++) { p = drift(p, 100, rand); assert.ok(p > 85 && p < 118, String(p)); }
  assert.notEqual(p, 100);
});
