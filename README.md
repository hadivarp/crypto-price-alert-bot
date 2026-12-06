# Price Alert Bot

A Telegram bot that watches crypto pairs and messages you the moment one crosses a line you set.
No dependencies, no database, no inbound port.

**Live bot: [@alertPriceDemo_bot](https://t.me/alertPriceDemo_bot)**
**Try the command parser in a browser: https://hadivarp.github.io/crypto-price-alert-bot/**

![The demo page: a command parsed and answered with the live bitcoin price, beside a live price table](docs/screenshot.png)

That page runs the bot's own `src/alerts.js` — the same parser and the same firing rule — against
real CoinGecko prices. Only Telegram's transport is stood in for.

## Setting an alert

All of these mean the same thing:

```
/alert btc > 68000
btc above 68k
/alert btc over 68,000
```

| Command | What it does |
|---|---|
| `/alert <pair> <above\|below> <price>` | Watch a threshold |
| `/list` | What you are watching, with current prices |
| `/del <number>` | Stop watching one |
| `/help` | The list above |

Pairs: BTC, ETH, SOL, TON, BNB, XRP, DOGE, ADA. Prices in USD. `above`/`over`/`>` and
`below`/`under`/`<` all work, thousands separators are ignored, and `k`, `m`, `b` are understood,
so `68k`, `68,000` and `68000` are the same number.

## It fires on the crossing, not the level

An alert has to see the price on the *near* side of your threshold before it can fire. Set
`btc > 68000` while bitcoin is at 70,000 and it will not fire immediately; it arms when the
price falls below 68,000, and fires the next time it rises through it. After firing it disarms
and re-arms the same way, so a price hovering on the line does not message you forty times.

## Running it

```bash
# 1. Get a token from @BotFather in Telegram
# 2. Run it
BOT_TOKEN=123456:AA… node src/bot.js
```

Node 18 or newer. Nothing to install — no `npm install` step, because there are no dependencies.

```bash
npm test     # 23 tests over the alert language, the firing rule and formatting
```

Alerts persist to `data/alerts.json`, written to a temp file and renamed so a crash mid-write
cannot truncate it.

## Running it on a server

[`deploy/`](deploy/) has a systemd unit, a bootstrap script and a runbook: a non-root `alertbot`
user, the code read-only at `/opt/alertbot`, state at `/var/lib/alertbot`, and the token in a
`600 root:root` file that systemd reads as root and the bot's own user cannot open.

```bash
# on the server, as root, once
bash deploy/bootstrap.sh "ssh-ed25519 AAAA... your-key"
# then, as alertbot
sudo alertbot-set-token && sudo systemctl start alertbot
```

See [deploy/README.md](deploy/README.md).

## Safety

The bot needs exactly one secret: the BotFather token. It never asks for a wallet key, a seed
phrase, an exchange API key or a password, because it never needs one — it reads public prices
and sends messages. If any "trading bot" asks you for a seed phrase or an exchange withdrawal
key, that is the scam, not the feature.

## Layout

```
src/alerts.js    the alert language: parsing, arming, firing   (shared with the web demo)
src/strings.js   every user-facing string
src/prices.js    CoinGecko, one request for all pairs, 20s cache
src/store.js     the JSON file
src/bot.js       long polling, commands, the watch loop
assets/demo.js   the web demo, importing src/alerts.js directly
deploy/          systemd unit, bootstrap, token helper, runbook
```

MIT licensed.
