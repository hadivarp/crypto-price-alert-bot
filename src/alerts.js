/* The alert language, shared verbatim by the Telegram bot (src/bot.js) and the web demo
   (assets/demo.js). One parser, one evaluator, one set of rules — so what the demo does is what
   the bot does. No Node or browser APIs in this file. */

export const PAIRS = {
  btc:  { id: 'bitcoin',          symbol: 'BTC'  },
  eth:  { id: 'ethereum',         symbol: 'ETH'  },
  sol:  { id: 'solana',           symbol: 'SOL'  },
  ton:  { id: 'the-open-network', symbol: 'TON'  },
  bnb:  { id: 'binancecoin',      symbol: 'BNB'  },
  xrp:  { id: 'ripple',           symbol: 'XRP'  },
  doge: { id: 'dogecoin',         symbol: 'DOGE' },
  ada:  { id: 'cardano',          symbol: 'ADA'  },
};

export const ALIASES = {
  bitcoin: 'btc', ether: 'eth', ethereum: 'eth', solana: 'sol', toncoin: 'ton',
  binance: 'bnb', ripple: 'xrp', doge: 'doge', dogecoin: 'doge', cardano: 'ada',
};

/* Thousands separators are dropped so "68,500" and "68500" parse the same way. */
export function normalise(s) {
  return String(s).replace(/[,_\s](?=\d{3}\b)/g, '');
}

/* "k"/"m"/"b", so "68k" means 68000 */
const SUFFIX = { k: 1e3, m: 1e6, b: 1e9 };

export function parseAmount(raw) {
  const t = normalise(raw).trim().toLowerCase().replace(/[$,]/g, '');
  const m = t.match(/^(\d+(?:\.\d+)?)\s*(k|m|b)?$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return m[2] ? n * SUFFIX[m[2]] : n;
}

export function resolvePair(word) {
  const w = normalise(word).trim().toLowerCase().replace(/[\/\-]?usd[t]?$/, '');
  if (PAIRS[w]) return w;
  if (ALIASES[w]) return ALIASES[w];
  return null;
}

const ABOVE = ['>', '>=', 'above', 'over', 'up'];
const BELOW = ['<', '<=', 'below', 'under', 'down'];

/* "/alert btc > 68000"  ·  "btc above 68k"  ·  "eth under 2.5k"
   Returns { pair, direction, threshold } or { error: <key> }. */
export function parseAlert(text) {
  const cleaned = normalise(text)
    .replace(/^\/alert(?:@\w+)?/i, '')
    // a multiplier that stands as its own word belongs to the number before it:
    // "68 k" is one amount, not an amount followed by a stray token
    .replace(/(\d+(?:\.\d+)?)\s+(k|m|b)\b/gi, '$1$2')
    .trim();
  if (!cleaned) return { error: 'usage' };

  const tokens = cleaned.split(/\s+/);
  let pair = null, direction = null, threshold = null;

  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (!pair) { const p = resolvePair(tok); if (p) { pair = p; continue; } }
    if (!direction) {
      if (ABOVE.includes(low)) { direction = 'above'; continue; }
      if (BELOW.includes(low)) { direction = 'below'; continue; }
      const lead = low.match(/^([<>]=?)(.+)$/);        // "btc >68000" with no space
      if (lead) {
        direction = lead[1].startsWith('>') ? 'above' : 'below';
        const n = parseAmount(lead[2]);
        if (n !== null) threshold = n;
        continue;
      }
    }
    if (threshold === null) { const n = parseAmount(tok); if (n !== null) { threshold = n; continue; } }
  }

  if (!pair) return { error: 'pair' };
  if (!direction) return { error: 'direction' };
  if (threshold === null) return { error: 'threshold' };
  return { pair, direction, threshold };
}

/* An alert fires on the crossing, not on the level: it needs one observation on the far side
   first, so an alert set below the current price does not fire the instant it is created. */
export function shouldFire(alert, price) {
  if (!Number.isFinite(price)) return false;
  const beyond = alert.direction === 'above' ? price >= alert.threshold : price <= alert.threshold;
  if (!alert.armed) return false;
  return beyond;
}

export function armState(alert, price) {
  if (!Number.isFinite(price)) return alert.armed;
  // armed once the price sits on the near side of the threshold
  return alert.direction === 'above' ? price < alert.threshold : price > alert.threshold;
}

export function formatPrice(n) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1000) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (n >= 1) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 6 });
}
