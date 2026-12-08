/* The demo imports the bot's own modules. Nothing about the alert language is reimplemented
   here: if src/alerts.js changes, this page changes with it. */
import { PAIRS, parseAlert, shouldFire, armState, formatPrice } from '../src/alerts.js';
import { S } from '../src/strings.js';

const $ = (id) => document.getElementById(id);
const CG = 'https://api.coingecko.com/api/v3/simple/price';
const IDS = [...new Set(Object.values(PAIRS).map((p) => p.id))].join(',');
const CHIPS = ['/alert btc > 50000', '/alert eth below 1k', '/list', '/help'];

let prices = {};
let touched = false;
let alerts = [];
let nextId = 1;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clock = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/* ---------- chat ---------- */
function bubble(text, kind) {
  const el = document.createElement('div');
  el.className = `bubble bubble--${kind}`;
  el.textContent = text;
  const time = document.createElement('span');
  time.className = 'bubble-time';
  time.textContent = clock();
  el.appendChild(time);
  $('chat').appendChild(el);
  $('chat').scrollTop = $('chat').scrollHeight;
  return el;
}

/* ---------- the same command handling the bot does ---------- */
function handle(text) {
  const [cmdRaw, ...rest] = text.trim().split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const arg = rest.join(' ');

  if (cmd === '/start') return S.start('');
  if (cmd === '/help') return S.help;

  if (cmd === '/list') {
    if (!alerts.length) return S.listEmpty;
    const rows = alerts.map((a, i) =>
      S.row(i + 1, PAIRS[a.pair].symbol, S[a.direction], formatPrice(a.threshold), formatPrice(prices[a.pair])));
    return [S.list, ...rows].join('\n');
  }

  if (cmd === '/del') {
    const i = parseInt(arg, 10);
    if (!Number.isFinite(i)) return S.delUsage;
    const removed = alerts.splice(i - 1, 1)[0];
    if (!removed) return S.delUnknown;
    renderAlerts();
    return S.deleted(PAIRS[removed.pair].symbol);
  }

  const parsed = parseAlert(text);
  if (parsed.error) return S.err[parsed.error];

  const now = prices[parsed.pair];
  if (!Number.isFinite(now)) return S.priceFail;

  const alert = { id: nextId++, ...parsed, armed: armState(parsed, now) };
  alerts.push(alert);
  renderAlerts();

  const sym = PAIRS[alert.pair].symbol;
  return alert.armed
    ? S.added(sym, S[alert.direction], formatPrice(alert.threshold), formatPrice(now))
    : S.addedFiring(sym, S[alert.direction], formatPrice(alert.threshold), formatPrice(now));
}

function submit(text, { instant = false, seeded = false } = {}) {
  if (!text.trim()) return;
  if (!seeded) touched = true;
  bubble(text, 'me');
  const reply = handle(text);
  if (instant) bubble(reply, 'bot');
  else setTimeout(() => bubble(reply, 'bot'), 260);
}

/* Open on a worked example rather than an empty window. The command below is really parsed and
   really priced, so what the visitor reads first is the bot answering, not a mock-up. */
/* The opening exchange is a demonstration, not a record: while nobody has
   typed anything it is re-made on every price refresh, so the price the bot
   quotes is the same one the table shows. The moment someone sends a message
   the log becomes theirs and is left alone. */
function seed() {
  if (touched) return;
  $('chat').innerHTML = '';
  alerts = [];
  nextId = 1;
  bubble(S.start(''), 'bot');
  submit(CHIPS[0], { instant: true, seeded: true });
}

/* ---------- panels ---------- */
function renderPrices() {
  const keys = Object.keys(PAIRS);
  $('prices-body').innerHTML = keys
    .map((k) => {
      const p = prices[k];
      return `<tr>
        <td><span class="asset"><span class="asset-sym">${PAIRS[k].symbol}</span></span></td>
        <td class="num">${Number.isFinite(p) ? formatPrice(p) : '<span class="dash">—</span>'}</td>
      </tr>`;
    })
    .join('');
  $('chat-note').textContent = `${keys.length} pairs`;
}

function renderAlerts() {
  const body = $('armed-body');
  if (!alerts.length) {
    body.innerHTML = '<tr><td colspan="2" class="cell-empty">Nothing yet. Send a command.</td></tr>';
    $('armed-note').textContent = '';
    return;
  }
  body.innerHTML = alerts
    .map((a) => {
      const label = a.fired ? 'fired' : a.armed ? 'armed' : 'waiting to cross back';
      const cls = a.fired ? 'fired' : a.armed ? 'armed' : 'waiting';
      return `<tr>
        <td><span class="asset"><span class="asset-sym">${PAIRS[a.pair].symbol}</span>
          <span class="asset-name">${esc(S[a.direction])} ${esc(formatPrice(a.threshold))}</span></span></td>
        <td class="num"><span class="state state--${cls}">${label}</span></td>
      </tr>`;
    })
    .join('');
  $('armed-note').textContent = `${alerts.filter((a) => a.armed).length} armed`;
}

/* ---------- the watch, exactly as the bot runs it ---------- */
function check() {
  for (const a of alerts) {
    const now = prices[a.pair];
    if (!Number.isFinite(now)) continue;
    if (shouldFire(a, now)) {
      bubble(S.fired(PAIRS[a.pair].symbol, S[a.direction], formatPrice(a.threshold), formatPrice(now)), 'fire');
      a.armed = false;
      a.fired = true;
    } else if (!a.armed && armState(a, now)) {
      a.armed = true;
      a.fired = false;
    }
  }
  renderAlerts();
}

async function poll() {
  try {
    const r = await fetch(`${CG}?ids=${IDS}&vs_currencies=usd`, { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    const next = {};
    for (const [k, m] of Object.entries(PAIRS)) {
      const v = data[m.id]?.usd;
      if (Number.isFinite(v)) next[k] = v;
    }
    if (Object.keys(next).length) {
      prices = next;
      $('stamp').textContent = `Prices read ${clock()}`;
    }
  } catch (e) {
    $('stamp').textContent = 'Prices unavailable';
  }
  renderPrices();
  seed();
  check();
}

/* ---------- wiring ---------- */
$('chips').innerHTML = CHIPS
  .map((c) => `<button type="button" class="chip" data-cmd="${esc(c)}">${esc(c)}</button>`)
  .join('');

$('composer').addEventListener('submit', (e) => { e.preventDefault(); submit($('msg').value); $('msg').value = ''; });
document.addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (chip) submit(chip.dataset.cmd);
});
addEventListener('scroll', () => {
  document.querySelector('.topbar').classList.toggle('is-stuck', scrollY > 8);
}, { passive: true });

renderAlerts();
poll();
setInterval(poll, 30_000);
