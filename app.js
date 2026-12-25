import { STOCKS, COINS, START, fresh, parseCents, worth, trade, total, record, dayBase, stockLive, coinLive, marketHours, drift } from './engine.js';
import { SCENES, startScene } from './scene.js';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => el.querySelectorAll(q);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = cents => usd.format(cents / 100);
const signed = cents => (cents < 0 ? '−' : '+') + money(Math.abs(cents));
const priceText = p => p >= 1 ? usd.format(p) : '$' + p.toFixed(5);
const move = (now, then) => Math.round((now / then - 1) * 1e4) / 100; // percent, so tiny moves read as 0.00%
const pct = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2) + '%';
const units = q => q.toLocaleString('en-US', { maximumFractionDigits: q >= 1 ? 4 : 6 });
const tone = v => v < 0 ? 'down' : v > 0 ? 'up' : '';
const when = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/* ---------- saved state ---------- */
const STORE = 'paper64';
let S = load(), storageOk = true;
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORE);
    if (!raw) return fresh();
    const s = { ...fresh(), ...JSON.parse(raw) };
    if (!Number.isSafeInteger(s.cash) || !Array.isArray(s.trades) || !Array.isArray(s.hist)) throw Error('damaged');
    if (!SCENES.some(x => x.id === s.bg)) s.bg = 'mercury';
    return s;
  } catch {
    try { if (raw) localStorage.setItem(STORE + '-damaged', raw); } catch {}
    return fresh();
  }
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(S)); }
  catch { if (storageOk) toast('Your phone is not letting Paper64 save. Trades will be lost when you close it.'); storageOk = false; }
}
addEventListener('storage', e => { if (e.key === STORE) { S = load(); look(); render(); } }); // open in two tabs

/* ---------- prices ---------- */
const COIN = new Set(COINS.map(c => c[0]));
const NAME = Object.fromEntries([...STOCKS, ...COINS].map(([s, n]) => [s, n]));
const Q = {}; // sym -> { p: price now, base: last real price, pc: previous close, t, at, trail }
for (const [sym, , close, before] of [...STOCKS, ...COINS]) Q[sym] = { p: close, base: close, pc: before, t: 0, ...S.px[sym], at: 0, trail: [] };
let keyError = '';
const live = sym => (COIN.has(sym) ? coinLive : stockLive)(Q[sym], Date.now());
const priceOf = sym => Q[sym].p;
const changeFrom = sym => live(sym) ? Q[sym].pc : Q[sym].base; // simulated moves are measured from the last real price

function gotQuote(sym, price, before, t) {
  if (!(price > 0)) return;
  const q = Q[sym], moved = price !== q.base;
  Object.assign(q, { base: price, pc: before > 0 ? before : price, t, at: Date.now() });
  if (live(sym) || moved) q.p = price;
}
async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Object.assign(Error(r.statusText), { status: r.status });
  return r.json();
}
async function fetchStock(sym, key = S.key) {
  const q = await getJSON(`https://finnhub.io/api/v1/quote?symbol=${sym}&token=${encodeURIComponent(key)}`);
  gotQuote(sym, q.c, q.pc, q.t * 1000);
}
async function pollStock(sym) {
  if (!S.key) return;
  try { await fetchStock(sym); keyError = ''; }
  catch (e) { if (e.status === 401 || e.status === 403) keyError = 'Finnhub did not accept your key. Check it in Settings.'; }
}
async function pollCoin(sym) {
  try { const q = await getJSON(`https://api.exchange.coinbase.com/products/${sym}-USD/stats`); gotQuote(sym, +q.last, +q.open, Date.now()); } catch {}
}
const pollAll = () => Promise.all([...STOCKS.map(s => pollStock(s[0])), ...COINS.map(c => pollCoin(c[0]))]).then(tick);
let turn = 0;
setInterval(() => { if (!document.hidden) pollStock(STOCKS[turn++ % STOCKS.length][0]); }, 1250); // 48 a minute; the free plan allows 60
setInterval(() => { if (!document.hidden) COINS.forEach(c => pollCoin(c[0])); }, 5000);
document.addEventListener('visibilitychange', () => document.hidden ? persist() : pollAll());

function persist() {
  S.px = Object.fromEntries(Object.entries(Q).map(([s, { p, base, pc, t }]) => [s, { p, base, pc, t }]));
  save();
}
setInterval(() => {
  if (document.hidden) return;
  for (const sym in Q) {
    const q = Q[sym];
    if (!live(sym)) q.p = drift(q.p, q.base);
    q.trail.push([Date.now(), q.p]); if (q.trail.length > 600) q.trail.shift();
  }
  tick();
}, 2000);
setInterval(() => { if (!document.hidden) { snapshot(); drawBalance(); } }, 60000);
function snapshot() { S.hist = record(S.hist, Date.now(), total(S, priceOf)); persist(); }

/* ---------- explanations, using the user's own numbers ---------- */
function explain(term, sym) {
  const held = sym && S.pos[sym];
  return {
    status: () => ['Where prices come from',
      (keyError || (STOCKS.some(s => live(s[0])) ? 'Stock prices are real right now.'
        : S.key ? (marketHours(Date.now()) ? 'The market is closed today or your connection dropped, so stock prices are simulated around the last real price.' : 'The stock market is closed, so stock prices are simulated around the last real price until it opens.')
        : 'Stock prices are simulated from the Dec 24, 2026 closing price. Add a free data key in Settings for real ones.'))
      + (live('BTC') ? ' Crypto prices are real.' : ' Crypto prices are simulated until Coinbase can be reached.')],
    paper: () => ['Paper money', `It is pretend money for practice: you started with ${money(START)} and none of it is real.`],
    cash: () => ['Cash', `This is the part of your balance you haven't spent on anything: ${money(S.cash)} is ready to use.`],
    today: () => { const d = total(S, priceOf) - todayBase(); return ["Today's change", `Your whole balance is ${money(Math.abs(d))} ${d < 0 ? 'lower' : 'higher'} than it was at the start of today.`]; },
    holding: () => ['Holdings', Object.keys(S.pos).length ? `These are the things you own; together they are worth ${money(total(S, priceOf) - S.cash)} right now.` : 'These are the things you own, and you will see your first one here after you buy it.'],
    avg: () => ['Average cost', held ? `You paid ${priceText(held.cost / 100 / held.qty)} on average for each ${sym}, so you make money when the price is above that.` : 'This is what you paid on average for each share.'],
    gain: () => { const g = held ? worth(held, priceOf(sym)) - held.cost : 0; return ['Profit or loss', held ? `You paid ${money(held.cost)} and it is worth ${money(worth(held, priceOf(sym)))} now, so selling today would ${g < 0 ? 'lose' : 'make'} ${money(Math.abs(g))}.` : 'This is what something is worth now minus what you paid for it.']; },
    realized: () => { const t = S.trades.find(t => t.gain !== null); return ['Locked-in result', t ? `When you sold ${money(t.cents)} of ${t.sym}, you locked in a ${t.gain < 0 ? 'loss' : 'gain'} of ${money(Math.abs(t.gain))}, and later price moves can't change it.` : 'Once you sell, your gain or loss is final.']; },
    market: () => ['Market order', `It means "do it now at the current price", which for ${sym} is ${priceText(priceOf(sym))}.`],
    fraction: () => ['Part of a share', `You don't need a whole share: $100 buys ${units(100 / priceOf(sym))} of ${sym} at ${priceText(priceOf(sym))}.`],
    change: () => [live(sym) ? "Price change" : 'Simulated change', live(sym) ? `${sym} moved from ${priceText(Q[sym].pc)} ${COIN.has(sym) ? '24 hours ago' : 'at the last close'} to ${priceText(priceOf(sym))} now.` : `${sym}'s last real price was ${priceText(Q[sym].base)}, and the app has moved it to ${priceText(priceOf(sym))} for practice.`],
    feed: () => ['Practice feed', 'These trades are made up by the app to show what orders look like, so they are not real people or advice.'],
    simtrade: () => ['Simulated price', 'The real price was not available at that moment, so this trade used the practice price on your screen.'],
  }[term]();
}
const term = (id, text, sym = '') => `<button class="term" data-term="${id}" data-sym="${sym}">${text}</button>`;

/* ---------- screens ---------- */
let tab = 'home', kind = 'stocks', range = '1M';
const todayBase = () => dayBase(S.hist, new Date().setHours(0, 0, 0, 0));
const badge = sym => `<span class="badge" aria-hidden="true">${sym.slice(0, 4)}</span>`;
const row = sym => `<button class="row" data-open="${sym}">${badge(sym)}<span><b>${NAME[sym]}</b><span class="soft">${sym}</span></span>
  <span class="end num"><b data-px="${sym}"></b><span class="soft" data-ch="${sym}"></span></span></button>`;
const heldRow = sym => `<button class="row" data-open="${sym}">${badge(sym)}<span><b>${NAME[sym]}</b><span class="soft num">${units(S.pos[sym].qty)} ${sym}</span></span>
  <span class="end num"><b data-worth="${sym}"></b><span class="soft" data-gain="${sym}"></span></span></button>`;

const screens = {
  home: () => `<section class="hero"><p>Your ${term('paper', 'paper money')}</p><p class="total num" data-total></p>
      <p class="num"><span data-today></span> ${term('today', 'today')}<br>${term('cash', 'Cash')} <span data-cash></span></p></section>
    <section class="card glass"><h2>Balance</h2><div class="chart" id="balance"></div>
      <div class="seg" style="margin-top:12px">${Object.keys(RANGES).map(r => `<button data-range="${r}" aria-pressed="${r === range}">${r}</button>`).join('')}</div></section>
    <section class="card glass"><h2>${term('holding', 'Your holdings')}</h2>${Object.keys(S.pos).map(heldRow).join('') || `<p class="soft" style="margin:8px 0 14px">You don't own anything yet. Pick something below, or start with a company you know.</p><button class="cta" data-tab="trade">Make your first trade</button>`}</section>
    <section class="card glass"><div class="head"><h2>Popular</h2><button class="term soft" data-tab="trade">See all</button></div>${['NVDA', 'AAPL', 'TSLA', 'BTC', 'AMZN'].map(row).join('')}</section>
    <section class="card glass"><div class="head"><h2>Practice feed</h2><span class="soft">${term('feed', 'Made-up trades')}</span></div><ul class="feed" id="feed"></ul></section>`,
  trade: () => `<section class="hero"><h2>Trade</h2></section><section class="card glass">
      <div class="seg" style="margin-bottom:6px">${[['stocks', 'Stocks'], ['crypto', 'Crypto']].map(([k, n]) => `<button data-kind="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div>
      ${(kind === 'stocks' ? STOCKS : COINS).map(s => row(s[0])).join('')}</section>`,
  journal: () => `<section class="hero"><h2>Journal</h2></section><section class="card glass">${S.trades.map((t, i) => `<article class="entry">
      <div class="head"><b>${t.side === 'buy' ? 'Bought' : 'Sold'} ${NAME[t.sym] ?? esc(t.sym)}</b><b class="num">${money(t.cents)}</b></div>
      <p class="soft num">${units(t.qty)} ${esc(t.sym)} at ${priceText(t.price)}, ${when(t.time)}</p>
      ${t.gain === null ? '' : `<p class="num"><span class="${tone(t.gain)}">${signed(t.gain)}</span> <span class="soft">${term('realized', 'locked in')}</span></p>`}
      ${t.sim ? `<p class="soft">${term('simtrade', 'Used a simulated price')}</p>` : ''}
      <textarea rows="1" maxlength="1000" data-note="${S.trades.length - i}" aria-label="Note for this trade" placeholder="Why did you make this trade?">${esc(t.note)}</textarea></article>`).join('')
      || `<p style="margin-bottom:14px">Every trade you make is saved here with a note about why you made it. Reading them back is how you learn what works.</p><button class="cta" data-tab="trade">Make your first trade</button>`}</section>`,
};
function render() {
  $('#main').innerHTML = screens[tab]();
  for (const b of $$('nav button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (tab === 'home') { drawBalance(); drawFeed(); }
  tick();
}
const put = (el, text, cls) => { if (el.textContent !== text) el.textContent = text; if (cls !== undefined && el.className !== cls) el.className = cls; };
function tick() {
  for (const el of $$('[data-px]')) put(el, priceText(priceOf(el.dataset.px)));
  for (const el of $$('[data-ch]')) { const s = el.dataset.ch, v = move(priceOf(s), changeFrom(s)); put(el, pct(v), `${el.dataset.big ? '' : 'soft '}${tone(v)}${live(s) ? '' : ' sim'}`); }
  for (const el of $$('[data-worth]')) if (S.pos[el.dataset.worth]) put(el, money(worth(S.pos[el.dataset.worth], priceOf(el.dataset.worth))));
  for (const el of $$('[data-gain]')) { const p = S.pos[el.dataset.gain]; if (p) { const g = worth(p, priceOf(el.dataset.gain)) - p.cost; put(el, signed(g), 'soft ' + tone(g)); } }
  const now = total(S, priceOf), d = now - todayBase();
  for (const el of $$('[data-total]')) put(el, money(now));
  for (const el of $$('[data-cash]')) put(el, money(S.cash));
  for (const el of $$('[data-today]')) put(el, signed(d), tone(d));
  put($('#status'), keyError ? 'Key problem' : STOCKS.some(s => live(s[0])) ? 'Live' : S.key ? 'Market closed' : 'Simulated');
  if ($('#sheet').open) { drawTrail(); preview(); }
}

/* ---------- charts ---------- */
const RANGES = { '1W': 7, '1M': 30, '3M': 91, '1Y': 365 };
function lineChart(box, points, fmt, fmtTime, label) {
  const w = box.clientWidth, h = 150, top = 20, bottom = h - 24;
  if (!w || !points.length) return;
  const [t0, t1] = [points[0][0], points.at(-1)[0]];
  let lo = Math.min(...points.map(p => p[1])), hi = Math.max(...points.map(p => p[1]));
  const same = lo === hi; if (same) { lo *= .999; hi *= 1.001; }
  const x = t => t1 === t0 ? w - 5 : (t - t0) / (t1 - t0) * (w - 5), y = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
  const end = points.at(-1);
  box.innerHTML = `<svg role="img" aria-label="${label}: from ${fmt(points[0][1])} to ${fmt(end[1])}">
    <line x1="0" x2="${w}" y1="${top}" y2="${top}"/><line x1="0" x2="${w}" y1="${bottom}" y2="${bottom}"/>
    ${same ? '' : `<text x="0" y="${top - 6}">High ${fmt(hi)}</text><text x="${w}" y="${top - 6}" text-anchor="end">Low ${fmt(lo)}</text>`}
    <text x="0" y="${h - 6}">${t1 === t0 ? '' : fmtTime(t0)}</text><text x="${w}" y="${h - 6}" text-anchor="end">Now</text>
    <path d="M${points.length === 1 ? `0 ${y(end[1])}L` : ''}${points.map(p => x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('L')}"/>
    <circle cx="${x(end[0])}" cy="${y(end[1])}" r="5"/></svg><output hidden></output>`;
  const dot = $('circle', box), tip = $('output', box);
  box.onpointermove = box.onpointerdown = e => {
    const at = t0 + (e.clientX - box.getBoundingClientRect().left) / (w - 5) * (t1 - t0);
    const p = points.reduce((a, b) => Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a);
    dot.setAttribute('cx', x(p[0])); dot.setAttribute('cy', y(p[1]));
    tip.hidden = false; tip.textContent = `${fmt(p[1])}, ${fmtTime(p[0])}`;
    tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x(p[0]) - tip.offsetWidth / 2)) + 'px';
  };
  box.onpointerleave = box.onpointercancel = () => { tip.hidden = true; dot.setAttribute('cx', x(end[0])); dot.setAttribute('cy', y(end[1])); };
}
function drawBalance() {
  const box = $('#balance'); if (!box || $('output:not([hidden])', box)) return;
  const from = Date.now() - RANGES[range] * 864e5;
  lineChart(box, [...S.hist.filter(p => p[0] >= from), [Date.now(), total(S, priceOf)]], money, when, 'Your balance');
}
function drawTrail() {
  const box = $('#trail'); if (!box || $('output:not([hidden])', box)) return;
  const { trail, p } = Q[sheet.sym];
  lineChart(box, [...trail, [Date.now(), p]], priceText, t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), `${sheet.sym} price since you opened the app`);
}
addEventListener('resize', () => { drawBalance(); drawTrail(); });

/* ---------- made-up feed ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const made = () => ({ who: pick(['Sam', 'Ava', 'Leo', 'Maya', 'Theo', 'Nia', 'Kai', 'Rosa']), side: pick(['bought', 'bought', 'sold']), usd: pick([25, 50, 80, 100, 150, 200, 250, 400, 500, 1000]), sym: pick(Object.keys(Q)) });
const feed = Array.from({ length: 4 }, made);
function drawFeed() { const el = $('#feed'); if (el) el.innerHTML = feed.map(f => `<li><button data-open="${f.sym}">${f.who} ${f.side} $${f.usd} of ${NAME[f.sym]}</button></li>`).join(''); }
setInterval(() => { if (document.hidden || $('#feed:active')) return; feed.unshift(made()); feed.pop(); drawFeed(); }, 7000);

/* ---------- trade sheet ---------- */
let sheet = { sym: 'NVDA', side: 'buy', all: false };
function openSheet(sym, side = 'buy') {
  sheet = { sym, side, all: false };
  const p = S.pos[sym];
  $('#sheet').innerHTML = `<div class="head"><h2 id="sheet-title">${NAME[sym]} <span class="soft">${sym}</span></h2>${closeButton}</div>
    <div><p class="price num" data-px="${sym}"></p><p class="num"><span data-ch="${sym}" data-big="1"></span> ${term('change', 'change', sym)}</p></div>
    <div class="chart" id="trail"></div>
    ${p ? `<div class="soft num">You own ${units(p.qty)} ${sym}, worth <span data-worth="${sym}"></span><br>${term('avg', 'Average cost', sym)} ${priceText(p.cost / 100 / p.qty)}, ${term('gain', 'profit or loss', sym)} <span data-gain="${sym}"></span></div>
    <div class="seg">${['buy', 'sell'].map(s => `<button data-side="${s}" aria-pressed="${s === side}">${s === 'buy' ? 'Buy' : 'Sell'}</button>`).join('')}</div>` : ''}
    <label class="amount">$<input id="amount" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount in dollars"></label>
    <div class="chips">${[50, 100, 1000].map(n => `<button data-amount="${n}">$${n.toLocaleString('en-US')}</button>`).join('')}<button data-amount="all">${side === 'buy' ? 'All cash' : 'Sell all'}</button></div>
    <p class="soft num" id="preview"></p>
    <textarea id="note" rows="2" maxlength="1000" aria-label="Note" placeholder="Why this trade? (optional)"></textarea>
    <p class="error" id="trade-error" role="alert"></p>
    <button class="cta" id="submit">${side === 'buy' ? 'Buy' : 'Sell'} ${NAME[sym]}</button>
    <p class="soft">This is a ${term('market', 'market order', sym)}. You can buy ${term('fraction', 'part of a share', sym)}.</p>`;
  if (!$('#sheet').open) $('#sheet').showModal();
  tick();
}
const amount = () => sheet.all ? (sheet.side === 'buy' ? S.cash : worth(S.pos[sheet.sym], priceOf(sheet.sym))) : parseCents($('#amount').value);
function preview() {
  const { sym, side } = sheet, c = amount();
  if (sheet.all) $('#amount').value = (c / 100).toFixed(2); // follows the price until you type
  put($('#preview'), c > 0 ? `About ${units(c / 100 / priceOf(sym))} ${sym}. You'd have ${money(S.cash + (side === 'buy' ? -c : c))} in cash after.` : `You have ${money(S.cash)} in cash.`);
}
function submit() {
  const { sym, side, all } = sheet;
  try {
    S = trade(S, { sym, side, cents: amount(), all: all && side === 'sell', price: priceOf(sym), sim: !live(sym), time: Date.now(), note: $('#note').value.trim() });
  } catch (e) { $('#trade-error').textContent = e.message; return; }
  snapshot(); $('#sheet').close(); render();
  toast(`${side === 'buy' ? 'Bought' : 'Sold'} ${money(S.trades[0].cents)} of ${NAME[sym]}`);
}

/* ---------- settings ---------- */
const PREVIEW = {
  mercury: 'linear-gradient(160deg,#fff 40%,#9a9ca2 55%,#fff 66%,#4b4d53 80%,#eee)', chrome: 'linear-gradient(160deg,#08090b 40%,#8d9097 55%,#17181c 66%,#c9ccd3 80%,#111)',
  galaxy: 'radial-gradient(ellipse at 50% 45%,#ffe6c8,#c465b5 18%,#3b2f8f 45%,#07060f 75%)', night: 'linear-gradient(#050c1f,#1a2b55 80%,#060b18 81%)',
  aurora: 'linear-gradient(#0a0d25,#3b2a78 35%,#1fb56f 65%,#04121a 82%)', ocean: 'radial-gradient(circle at 68% 26%,#f4f1e4 9%,#0000 10%),linear-gradient(#0a1428,#20344f 55%,#0b1c2c 56%,#050d18)',
};
const closeButton = '<button class="round" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
function look() {
  const s = SCENES.find(x => x.id === S.bg);
  document.body.dataset.tone = s.tone;
  document.body.classList.toggle('plain', S.glass === 0);
  document.body.style.setProperty('--g', S.glass / 100);
  document.documentElement.style.background = $('meta[name=theme-color]').content = s.color;
  scene.set(S.bg, S.glass / 100);
}
function openSettings() {
  $('#settings').innerHTML = `<div class="head"><h2 id="settings-title">Settings</h2>${closeButton}</div>
    <div class="scenes">${SCENES.map(s => `<button data-bg="${s.id}" aria-pressed="${s.id === S.bg}"><i style="background:${PREVIEW[s.id]}"></i>${s.name}</button>`).join('')}</div>
    <div><label for="glass"><b>Glass</b></label><input type="range" id="glass" min="0" max="100" value="${S.glass}"><div class="head soft"><span>Plain</span><span>Full liquid glass</span></div></div>
    <div><label for="key"><b>Real stock prices</b></label>
      <ol class="soft"><li>Make a free account at <a href="https://finnhub.io/register" target="_blank" rel="noopener">finnhub.io/register</a></li><li>Copy the API key it shows you</li><li>Paste it here. It stays on this phone.</li></ol>
      <input type="text" id="key" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Your Finnhub key" value="${esc(S.key)}" style="margin-top:10px">
      <p class="soft" id="key-result" role="status">${esc(keyError)}</p></div>
    <button class="cta" id="save-key">Save key</button>
    <p class="soft">Your trades are saved only on this phone. Clearing your browser's data erases them.</p>`;
  $('#settings').showModal();
}
async function saveKey() {
  const key = $('#key').value.trim(), out = $('#key-result');
  if (!key) { S.key = keyError = ''; save(); tick(); out.textContent = 'Key removed. Stock prices are simulated.'; return; }
  out.textContent = 'Checking your key…';
  try { await fetchStock('AAPL', key); }
  catch (e) { out.textContent = e.status === 401 || e.status === 403 ? 'Finnhub did not accept that key. Copy it again and make sure nothing is missing.' : 'Could not reach Finnhub. Check your connection and try again.'; return; }
  S.key = key; keyError = ''; save();
  out.textContent = 'Key works. Loading real prices.';
  await pollAll();
  out.textContent = marketHours(Date.now()) ? 'Key works. Stock prices are real while the market is open.' : 'Key works. The market is closed, so prices start from the last real close.';
}

/* ---------- events ---------- */
let toastTimer;
function toast(text) { $('#toast').textContent = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').textContent = '', 3500); }
document.addEventListener('click', e => {
  if (e.target.matches('dialog')) { // close when tapping outside the panel, not on its padding
    const r = e.target.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) e.target.close();
    return;
  }
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; render(); scrollTo(0, 0); }
  else if (d.term) { const [title, text] = explain(d.term, d.sym); $('#explain').innerHTML = `<div class="head"><h2 id="explain-title">${title}</h2>${closeButton}</div><p>${esc(text)}</p>`; $('#explain').showModal(); }
  else if ('close' in d) b.closest('dialog').close();
  else if (d.open) openSheet(d.open);
  else if (d.range) { range = d.range; for (const x of $$('[data-range]')) x.setAttribute('aria-pressed', x === b); drawBalance(); }
  else if (d.kind) { kind = d.kind; render(); }
  else if (d.side) { const note = $('#note').value; openSheet(sheet.sym, d.side); $('#note').value = note; }
  else if (d.amount) { sheet.all = d.amount === 'all'; if (!sheet.all) $('#amount').value = d.amount; $('#trade-error').textContent = ''; preview(); }
  else if (d.bg) { S.bg = d.bg; for (const x of $$('[data-bg]')) x.setAttribute('aria-pressed', x === b); look(); save(); }
  else if (b.id === 'submit') submit();
  else if (b.id === 'open-settings') openSettings();
  else if (b.id === 'save-key') saveKey();
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'glass') { S.glass = +el.value; look(); }
  else if (el.id === 'amount') { sheet.all = false; $('#trade-error').textContent = ''; preview(); }
  else if (el.dataset.note) { S.trades[S.trades.length - el.dataset.note].note = el.value; save(); }
});
document.addEventListener('change', e => { if (e.target.id === 'glass') save(); });

const scene = startScene($('#scene'));
look();
if (!S.hist.length) snapshot();
render();
pollAll();
