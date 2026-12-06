/* Every user-facing string the bot sends. */
export const S = {
  start: (name) =>
    `Hello${name ? ' ' + name : ''}. I watch crypto prices and message you when one crosses a line you set.\n\n` +
    `Set one like this:\n  /alert btc > 68000\n  /alert eth below 2.5k\n\n` +
    `/list shows what you are watching.`,
  help:
    `/alert <pair> <above|below> <price> — watch a threshold\n` +
    `/list — what you are watching\n` +
    `/del <number> — stop watching one\n\n` +
    `Pairs: BTC, ETH, SOL, TON, BNB, XRP, DOGE, ADA. Prices are in USD.`,
  added: (sym, dir, price, now) =>
    `Watching ${sym}. I will message you when it goes ${dir} ${price}.\n` +
    `It is ${now} right now.`,
  addedFiring: (sym, dir, price, now) =>
    `Watching ${sym} ${dir} ${price}, but it is already ${now}.\n` +
    `I will tell you when it crosses back and then crosses again.`,
  fired: (sym, dir, price, now) => `${sym} is ${now} — it went ${dir} ${price}.`,
  list: 'You are watching:',
  listEmpty: 'You are not watching anything yet. Try /alert btc > 68000',
  row: (i, sym, dir, price, now) => `${i}. ${sym} ${dir} ${price}  ·  now ${now}`,
  deleted: (sym) => `Stopped watching ${sym}.`,
  delUsage: 'Which one? /del 1 — the number comes from /list.',
  delUnknown: 'No alert with that number. /list shows them.',
  above: 'above', below: 'below',
  err: {
    usage: 'Tell me a pair, a direction and a price: /alert btc > 68000',
    pair: 'I do not know that pair. I watch BTC, ETH, SOL, TON, BNB, XRP, DOGE and ADA.',
    direction: 'Say above or below: /alert btc above 68000',
    threshold: 'I need a price: /alert btc above 68000',
  },
  priceFail: 'The price source did not answer. I will try again shortly.',
  limit: (n) => `You already have ${n} alerts, which is the limit. Remove one with /del first.`,
};
