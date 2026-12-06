# Authentication and security

PurgeBot works the same way as Radarr and Sonarr. Visitors on your local network get in without a password by default, and everyone else has to log in.

## Login

- **First account.** When no account exists, visitors from outside your local network are sent to `/setup` to create one. From inside your local network, open `/setup` yourself if you want a login.
- **Sessions.** Passwords are stored as bcrypt hashes. A session lasts 30 days and survives container restarts.
- **Password guessing.** Login, setup, password change and API key rotation allow 5 attempts, then 1 attempt per minute from the same address.
- **Forms are protected.** Every request that changes something needs a token tied to your session, so another website cannot make changes on your behalf.
- **Hidden secrets.** Webhook URLs and the Gotify token are never sent back to the browser. Saving the page without touching them keeps the stored values.

## Who has to log in

| Setting | What it does |
|---------|--------------|
| `AUTH_REQUIRED=disabled_for_local_addresses` | The default. Visitors from trusted networks get in without a password. |
| `AUTH_REQUIRED=enabled` | Everyone has to log in, also on your local network. |
| `TRUSTED_NETWORKS` | Comma-separated networks that skip the login. The default is loopback and the private address ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, link-local and IPv6 ULA). |
| `TRUSTED_PROXIES` | Comma-separated addresses of reverse proxies. Only these are trusted to pass on the real client address. Set it if PurgeBot runs behind a reverse proxy. |

A value set as an environment variable is locked in the web UI, so it cannot be changed from the browser.

## API key

Each install has a random API key, shown under **Settings > Security**. Scripts, Homepage widgets and other tools can send it as an `X-API-Key: <key>` header, or as `?apiKey=<key>` in the URL, instead of logging in. Requests that change something also need a CSRF token, see [Development notes](DEVELOPMENT.md#api). You can rotate the key on the same page. Rotating the key and changing the password both ask for your current password.

## Audit log

Security-related events are written to `/config/logs/audit-YYYY-MM-DD.log`, one JSON object per line. This covers login attempts, config changes, manual cleanup runs, deleted messages per channel, sort moves and attempts to add the bot to another server. Old files are removed after the number of days set in **Log Retention**.

```bash
# Login events today
tail /config/logs/audit-$(date +%Y-%m-%d).log | jq 'select(.event | startswith("auth."))'

# What was deleted today
jq 'select(.event == "discord.delete_batch")' /config/logs/audit-$(date +%Y-%m-%d).log
```

## Discord safety

- The bot does not need Administrator. See the permissions table in the [README](../README.md#1-create-the-discord-bot).
- The bot leaves any server other than `GUILD_ID` as soon as it is added.
- Notifications are only sent to `discord.com` and `discordapp.com` webhook addresses, checked on every send. The Gotify address must start with `http://` or `https://`.
- The bot token is only read from `DISCORD_TOKEN`. It is never written to `config.yaml` or returned by the API.

## Files in `/config`

| File | Mode | Contents |
|------|------|----------|
| `config.yaml` | 0644 | Categories, retention, schedule and webhooks |
| `auth.json` | 0600 | Username, password hash and API key |
| `sessions.json` | 0600 | Active sessions |
| `session-secret` | 0600 | Secret used to sign session cookies |
| `logs/purgebot-*.log` | umask | Runtime log |
| `logs/audit-*.log` | 0600 | Audit log |

If `/config` is shared over SMB, set the share to Secure or Private. File modes do not stop an SMB client that connects as the share owner.

To report a security problem, see [SECURITY.md](../SECURITY.md).
