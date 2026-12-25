export const START = 6400000; // cents

// symbol, name, last close, close before (real closes from 2026-12-24)
export const STOCKS = [
  ['NVDA', 'Nvidia', 141.83, 140.81], ['AAPL', 'Apple', 345.67, 342.43], ['TSLA', 'Tesla', 393.52, 394.02],
  ['MSFT', 'Microsoft', 466.63, 460.21], ['AMZN', 'Amazon', 274.21, 273.24], ['GOOGL', 'Alphabet (Google)', 292.91, 289.42],
  ['META', 'Meta', 736.89, 730.22], ['AMD', 'AMD', 481.10, 487.62], ['NFLX', 'Netflix', 65.59, 64.75],
  ['PLTR', 'Palantir', 208.16, 207.83], ['DIS', 'Disney', 136.27, 134.94], ['KO', 'Coca-Cola', 94.07, 93.59],
];
export const COINS = [
  ['BTC', 'Bitcoin', 49684.38, 47688.35], ['ETH', 'Ethereum', 1572.39, 1542.86], ['SOL', 'Solana', 61.61, 59.55],
  ['XRP', 'XRP', 0.8163, 0.7846], ['DOGE', 'Dogecoin', 0.05043, 0.05005], ['ADA', 'Cardano', 0.13219, 0.12866],
];

export const fresh = () => ({ cash: START, pos: {}, trades: [], hist: [], bg: 'mercury', glass: 60, key: '', px: {} });

/** "1,000.50", "$20", "10,50" -> cents, or NaN */
export function parseCents(text) {
  let s = text.replace(/[$\s]/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(/,(\d{0,2})$/, '.$1');
  return /^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(s) ? Math.round(Number(s) * 100) : NaN;
}

export const worth = (pos, price) => Math.round((pos?.qty ?? 0) * price * 100);

/** Returns the next state, or throws an Error with a message for the user. */
export function trade(s, { sym, side, cents, all = false, price, sim, time, note = '' }) {
  if (!(price > 0)) throw Error('There is no price yet. Try again in a moment.');
  const held = s.pos[sym] ?? { qty: 0, cost: 0 };
  const pos = { ...s.pos };
  let cash, qty, gain = null;
  if (side === 'sell') {
    if (!held.qty) throw Error(`You don't own any ${sym} to sell.`);
    const value = worth(held, price);
    if (cents === value) all = true;
    if (all) cents = value;
  }
  if (!all && !(Number.isSafeInteger(cents) && cents > 0)) throw Error('Enter an amount like 100 or 49.50.');
  if (side === 'buy') {
    if (cents > s.cash) throw Error('That is more than the cash you have.');
    qty = cents / 100 / price;
    cash = s.cash - cents;
    pos[sym] = { qty: held.qty + qty, cost: held.cost + cents };
  } else {
    if (cents > worth(held, price)) throw Error(`That is more ${sym} than you own.`);
    qty = all ? held.qty : cents / 100 / price;
    const cost = all ? held.cost : Math.round(held.cost * qty / held.qty);
    gain = cents - cost;
    cash = s.cash + cents;
    if (all) delete pos[sym]; else pos[sym] = { qty: held.qty - qty, cost: held.cost - cost };
  }
  return { ...s, cash, pos, trades: [{ sym, side, cents, qty, price, sim, time, note, gain }, ...s.trades] };
}

export const total = (s, priceOf) =>
  Object.entries(s.pos).reduce((sum, [sym, p]) => sum + worth(p, priceOf(sym)), s.cash);

const HOUR = 36e5, DAY = 24 * HOUR;
/** One point a minute for a day, hourly for a week, then daily for just over a year. */
export function record(hist, time, cents) {
  const step = age => age < DAY ? 6e4 : age < 7 * DAY ? HOUR : DAY;
  const out = [];
  for (const p of hist) {
    const age = time - p[0], prev = out.at(-1);
    if (age > 370 * DAY) continue;
    if (prev && Math.floor(prev[0] / step(age)) === Math.floor(p[0] / step(age))) out.pop();
    out.push(p);
  }
  out.push([time, cents]);
  return out;
}

/** Balance to compare today with: the last one before midnight, else the first ever. */
export const dayBase = (hist, midnight) => (hist.findLast(p => p[0] < midnight) ?? hist[0])?.[1] ?? START;

const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
export function marketHours(now) {
  const p = Object.fromEntries(NY.formatToParts(now).map(x => [x.type, x.value]));
  const m = p.hour * 60 + +p.minute;
  return !['Sat', 'Sun'].includes(p.weekday) && m >= 570 && m < 960;
}

/** quote: { t: time of last real trade, at: when we fetched it }. An old last trade means a holiday or early close. */
export const stockLive = (q, now) => marketHours(now) && now - q.at < 9e4 && now - q.t < 20 * 6e4;
export const coinLive = (q, now) => now - q.at < 3e4;

/** Random step that is pulled gently back toward the last real price. */
export function drift(price, base, rand = Math.random) {
  const kick = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  return price * Math.exp(0.0006 * kick + 0.0005 * Math.log(base / price));
}
