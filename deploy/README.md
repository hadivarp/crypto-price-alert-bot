# Deploying the bot

A Debian or Ubuntu host, a non-root service user, a systemd unit, and a token the bot can use
but cannot read. Nothing here is specific to one server; pass your own host and key.

## What it sets up

```
/opt/alertbot              the code, owned by root, read-only to the bot
/var/lib/alertbot          alerts.json, the only thing the bot may write
/etc/alertbot/alertbot.env BOT_TOKEN, 600 root:root
/etc/systemd/system/alertbot.service
/usr/local/sbin/alertbot-set-token
```

## Why the token file is root-owned and the bot still reads it

systemd parses `EnvironmentFile=` as root, before it drops to `User=alertbot`. So the config can
be `600 root:root`: the token reaches the process environment, and the bot's own user has no
permission to open the file. A leak in the bot cannot read it off disk.

## Run it

On the server, as root, once:

```bash
curl -fsSL https://raw.githubusercontent.com/hadivarp/crypto-price-alert-bot/main/deploy/bootstrap.sh \
  -o bootstrap.sh
bash bootstrap.sh "ssh-ed25519 AAAA... your-key"
```

It installs Node 20 if the host has nothing recent enough, creates the `alertbot` user with your
key in `authorized_keys`, clones the code, writes an **empty** config, installs the unit and
enables it. It deliberately does not start the bot: there is no token yet.

## Fill in the token

```bash
ssh -i ~/.ssh/<your-key> alertbot@<host>
sudo alertbot-set-token      # hidden prompt; checks the shape before writing
sudo systemctl start alertbot
systemctl status alertbot --no-pager
```

`alertbot-set-token` reads the token from a hidden prompt, so it never appears in `ps`, in
`~/.bash_history`, or on screen. It writes to a temp file in the same directory and renames, so
a half-written config can never be loaded.

## What the service user may do

`/etc/sudoers.d/alertbot` grants exactly five commands: `alertbot-set-token`, and
`systemctl start|stop|restart|status alertbot`. No general sudo, no shell as root.

The unit itself runs with `ProtectSystem=strict`, an empty `CapabilityBoundingSet`,
`NoNewPrivileges`, and `ReadWritePaths=/var/lib/alertbot` — the bot can reach the network and
write its own alerts file, and nothing else.

`MemoryDenyWriteExecute` is deliberately `no`: Node's JIT writes pages and then executes them,
and the service will not start with it on.

## Watching it

```bash
journalctl -u alertbot -f            # follow
journalctl -u alertbot -n 100 --no-pager
systemctl status alertbot --no-pager
```

On a healthy start the first line is `@<botname> is up. Watching 8 pairs every 60s.`

## Updating

```bash
sudo -i
cd /opt/alertbot && git pull && systemctl restart alertbot
```

The alerts file in `/var/lib/alertbot` is untouched by a pull, so nobody loses their thresholds.

## Removing it

```bash
sudo systemctl disable --now alertbot
sudo rm -f /etc/systemd/system/alertbot.service /etc/sudoers.d/alertbot /usr/local/sbin/alertbot-set-token
sudo rm -rf /opt/alertbot /etc/alertbot /var/lib/alertbot
sudo systemctl daemon-reload
sudo deluser --remove-home alertbot
```
