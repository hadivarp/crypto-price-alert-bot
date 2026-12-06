#!/usr/bin/env bash
# Prepare a fresh Debian/Ubuntu host to run the Price Alert Bot.
#
# Run once, as root, on the server:
#     bash bootstrap.sh "<ssh-ed25519 AAAA... your key>"
#
# It creates the alertbot user, installs Node, lays down the code, writes an EMPTY config and
# installs the service — then stops. It never starts the bot, because there is no token yet.
set -euo pipefail

PUBKEY="${1:-}"
REPO="${REPO:-https://github.com/hadivarp/crypto-price-alert-bot.git}"
USER_NAME=alertbot
APP_DIR=/opt/alertbot
STATE_DIR=/var/lib/alertbot
CONF_DIR=/etc/alertbot

[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
[ -n "$PUBKEY" ] || { echo "usage: bash bootstrap.sh \"<ssh public key>\"" >&2; exit 1; }
case "$PUBKEY" in ssh-ed25519*|ssh-rsa*|ecdsa-sha2*) ;; *) echo "that does not look like an SSH public key" >&2; exit 1 ;; esac

say() { printf '\n== %s\n' "$1"; }

say "packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git >/dev/null

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  say "node 20"
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
echo "node $(node -v)"

say "user ${USER_NAME}"
if ! id -u "$USER_NAME" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "Price Alert Bot" "$USER_NAME"
fi
install -d -m 700 -o "$USER_NAME" -g "$USER_NAME" "/home/$USER_NAME/.ssh"
touch "/home/$USER_NAME/.ssh/authorized_keys"
grep -qxF "$PUBKEY" "/home/$USER_NAME/.ssh/authorized_keys" || echo "$PUBKEY" >> "/home/$USER_NAME/.ssh/authorized_keys"
chown "$USER_NAME:$USER_NAME" "/home/$USER_NAME/.ssh/authorized_keys"
chmod 600 "/home/$USER_NAME/.ssh/authorized_keys"

say "code at ${APP_DIR}"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --quiet origin && git -C "$APP_DIR" reset --quiet --hard origin/main
else
  rm -rf "$APP_DIR"
  git clone --quiet --depth 1 "$REPO" "$APP_DIR"
fi
chown -R root:root "$APP_DIR"       # the bot reads its code, it does not write it
find "$APP_DIR" -type d -exec chmod 755 {} +
find "$APP_DIR" -type f -exec chmod 644 {} +

say "state at ${STATE_DIR}"
install -d -m 750 -o "$USER_NAME" -g "$USER_NAME" "$STATE_DIR"

say "config at ${CONF_DIR}"
install -d -m 755 -o root -g root "$CONF_DIR"
if [ ! -f "$CONF_DIR/alertbot.env" ]; then
  install -m 600 -o root -g root "$APP_DIR/deploy/alertbot.env.example" "$CONF_DIR/alertbot.env"
  echo "wrote $CONF_DIR/alertbot.env with an EMPTY BOT_TOKEN"
else
  echo "$CONF_DIR/alertbot.env already exists, left alone"
fi
chmod 600 "$CONF_DIR/alertbot.env"

say "token helper"
install -m 750 -o root -g root "$APP_DIR/deploy/alertbot-set-token" /usr/local/sbin/alertbot-set-token

say "sudo rule"
# Exactly the four things the operator needs, and nothing else.
cat > /etc/sudoers.d/alertbot <<RULE
${USER_NAME} ALL=(root) NOPASSWD: /usr/local/sbin/alertbot-set-token, \\
  /bin/systemctl start alertbot, /bin/systemctl stop alertbot, \\
  /bin/systemctl restart alertbot, /bin/systemctl status alertbot, \\
  /usr/bin/systemctl start alertbot, /usr/bin/systemctl stop alertbot, \\
  /usr/bin/systemctl restart alertbot, /usr/bin/systemctl status alertbot
RULE
chmod 440 /etc/sudoers.d/alertbot
visudo -cf /etc/sudoers.d/alertbot >/dev/null

say "service"
install -m 644 "$APP_DIR/deploy/alertbot.service" /etc/systemd/system/alertbot.service
systemctl daemon-reload
systemctl enable alertbot >/dev/null
echo "enabled (not started: there is no token yet)"

cat <<DONE

Ready. The bot is installed and will start on boot, but it is NOT running: the
token is empty on purpose.

To finish, from your laptop:

    ssh -i ~/.ssh/<your-key> ${USER_NAME}@<this-host>
    sudo alertbot-set-token          # paste the token at the hidden prompt
    sudo systemctl start alertbot
    systemctl status alertbot --no-pager

DONE
