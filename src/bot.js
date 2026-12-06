#!/usr/bin/env node
/* A bilingual Telegram price-alert bot. Long polling, no dependencies, no inbound port.
 *
 * It needs exactly one secret: BOT_TOKEN, the token @BotFather gives you.
 * It never asks for, stores or transmits a wallet key, a seed phrase or an exchange
 * credential, because it never needs one: it only reads public prices and sends messages.
 *
 *   BOT_TOKEN=123:abc node src/bot.js
 */
import { PAIRS, parseAlert, shouldFire, armState, formatPrice } from './alerts.js';
import { getPrices } from './prices.js';
import { Store } from './store.js';
import { S } from './strings.js';

const TOKEN = process.env.BOT_TOKEN;
const API = `https://api.telegram.org/bot${TOKEN}`;
const DATA_FILE = process.env.DATA_FILE || new URL('../data/alerts.json', import.meta.url).pathname;
const POLL_SECONDS = 50;
const CHECK_MS = Number(process.env.CHECK_MS || 60_000);
const MAX_ALERTS = 20;

if (!TOKEN) {
  console.error('BOT_TOKEN is not set. Get one from @BotFather, then:\n  BOT_TOKEN=... node src/bot.js');
  process.exit(1);
}

const store = await new Store(DATA_FILE).load();
let offset = 0;
let running = true;

async function call(method, body) {
  const res = await fetch(`${API}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout((POLL_SECONDS + 15) * 1000),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

const send = (chatId, text) =>
  call('sendMessage', { chat_id: chatId, text, disable_web_page_preview: true })
    .catch((e) => console.error('send failed:', e.message));

/* ---------- commands ---------- */
async function handle(msg) {
  const chatId = msg.chat?.id;
  const text = (msg.text || '').trim();
  if (!chatId || !text) return;

  const chat = store.chat(chatId);
  const [cmdRaw, ...rest] = text.split(/\s+/);
  const cmd = cmdRaw.toLowerCase().replace(/@\w+$/, '');
  const arg = rest.join(' ');

  let prices = {};
  try { prices = await getPrices(); } catch (e) { /* handled per command below */ }

  switch (cmd) {
    case '/start':
      await send(chatId, S.start(msg.from?.first_name || ''));
      break;

    case '/help':
      await send(chatId, S.help);
      break;

    case '/alert': {
      if (chat.alerts.length >= MAX_ALERTS) { await send(chatId, S.limit(MAX_ALERTS)); break; }
      const parsed = parseAlert(text);
      if (parsed.error) { await send(chatId, S.err[parsed.error]); break; }

      const now = prices[parsed.pair];
      if (!Number.isFinite(now)) { await send(chatId, S.priceFail); break; }

      const alert = {
        id: chat.nextId++,
        pair: parsed.pair,
        direction: parsed.direction,
        threshold: parsed.threshold,
        armed: armState(parsed, now),
      };
      chat.alerts.push(alert);
      await store.save();

      const sym = PAIRS[alert.pair].symbol;
      const dirWord = S[alert.direction];
      const line = alert.armed
        ? S.added(sym, dirWord, formatPrice(alert.threshold), formatPrice(now))
        : S.addedFiring(sym, dirWord, formatPrice(alert.threshold), formatPrice(now));
      await send(chatId, line);
      break;
    }

    case '/list': {
      if (!chat.alerts.length) { await send(chatId, S.listEmpty); break; }
      const rows = chat.alerts.map((a, i) =>
        S.row(i + 1, PAIRS[a.pair].symbol, S[a.direction], formatPrice(a.threshold),
              formatPrice(prices[a.pair])));
      await send(chatId, [S.list, ...rows].join('\n'));
      break;
    }

    case '/del': {
      const i = parseInt(arg, 10);
      if (!Number.isFinite(i)) { await send(chatId, S.delUsage); break; }
      const removed = chat.alerts.splice(i - 1, 1)[0];
      if (!removed) { await send(chatId, S.delUnknown); break; }
      await store.save();
      await send(chatId, S.deleted(PAIRS[removed.pair].symbol));
      break;
    }

    default: {
      // a bare "btc > 68000" with no command is accepted too
      if (!cmd.startsWith('/')) {
        const parsed = parseAlert(text);
        if (!parsed.error) { await handle({ ...msg, text: '/alert ' + text }); return; }
      }
      break;
    }
  }
}

/* ---------- the watch ---------- */
async function check() {
  let prices;
  try { prices = await getPrices({ force: true }); }
  catch (e) { console.error('price check failed:', e.message); return; }

  let dirty = false;
  for (const [chatId, chat] of store.allChats()) {
    const keep = [];
    for (const a of chat.alerts) {
      const now = prices[a.pair];
      if (!Number.isFinite(now)) { keep.push(a); continue; }

      if (shouldFire(a, now)) {
        await send(chatId, S.fired(PAIRS[a.pair].symbol, S[a.direction],
                                   formatPrice(a.threshold), formatPrice(now)));
        a.armed = false;          // fires on the crossing; re-arms when it crosses back
        dirty = true;
      } else if (!a.armed && armState(a, now)) {
        a.armed = true;
        dirty = true;
      }
      keep.push(a);
    }
    chat.alerts = keep;
  }
  if (dirty) await store.save();
}

/* ---------- long polling ---------- */
async function poll() {
  while (running) {
    try {
      const updates = await call('getUpdates', { offset, timeout: POLL_SECONDS, allowed_updates: ['message'] });
      for (const u of updates) {
        offset = u.update_id + 1;
        if (u.message) await handle(u.message).catch((e) => console.error('handler:', e.message));
      }
    } catch (e) {
      if (running) {
        console.error('poll:', e.message);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
}

const me = await call('getMe', {});
console.log(`@${me.username} is up. Watching ${Object.keys(PAIRS).length} pairs every ${CHECK_MS / 1000}s.`);
console.log(`Alerts file: ${DATA_FILE}`);

const timer = setInterval(() => check().catch((e) => console.error('check:', e.message)), CHECK_MS);
check().catch(() => {});
poll();

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    running = false;
    clearInterval(timer);
    await store.save();
    console.log('\nstopped, alerts saved');
    process.exit(0);
  });
}
