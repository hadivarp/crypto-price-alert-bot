/* The price source. CoinGecko's public endpoint needs no key and allows a modest rate;
   one request covers every pair the bot watches, so the poll is a single call. */
import { PAIRS } from './alerts.js';

const ENDPOINT = 'https://api.coingecko.com/api/v3/simple/price';
const IDS = [...new Set(Object.values(PAIRS).map((p) => p.id))].join(',');

let cache = { at: 0, prices: {} };
const TTL_MS = 20_000;

export async function getPrices({ force = false } = {}) {
  if (!force && Date.now() - cache.at < TTL_MS) return cache.prices;

  const res = await fetch(`${ENDPOINT}?ids=${IDS}&vs_currencies=usd`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`price source answered ${res.status}`);
  const data = await res.json();

  const prices = {};
  for (const [key, meta] of Object.entries(PAIRS)) {
    const v = data[meta.id]?.usd;
    if (Number.isFinite(v)) prices[key] = v;
  }
  if (!Object.keys(prices).length) throw new Error('price source returned nothing usable');

  cache = { at: Date.now(), prices };
  return prices;
}

export const lastPrices = () => cache.prices;
