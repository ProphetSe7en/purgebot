# Development notes

## Building from source

```bash
git clone https://github.com/prophetse7en/purgebot.git
cd purgebot
docker build -t purgebot .
docker run -d --name purgebot -p 3050:3050 \
  -e DISCORD_TOKEN=... -e GUILD_ID=... \
  -v ./config:/config purgebot
```

## Command line

```bash
# Read channels from Discord and update the config
docker exec purgebot node src/bot.js --sync

# Run a cleanup now
docker exec purgebot node src/bot.js --now
```

The web UI does the same, so these are mostly useful for scripts.

## Code layout

PurgeBot is one Node.js process. The Express web server runs next to the Discord bot and shares its config and Discord client.

```
src/
├── bot.js              # Config, cleanup, rules, schedule, Discord client
└── ui/
    ├── server.js       # Express setup, middleware, routes
    ├── auth.js         # Login, sessions, API key, trusted networks
    ├── csrf.js         # Form protection
    ├── ratelimit.js    # Limits on login attempts and API calls
    ├── audit.js        # Audit log
    ├── public/
    │   └── index.html  # Web UI (Alpine.js and a compiled Tailwind stylesheet)
    └── routes/
        ├── config.js   # Read and save settings
        ├── control.js  # Run, dry run, sync, sort, Purge All, recovery
        ├── logs.js     # Log files and live log stream
        ├── stats.js    # Statistics and live status
        └── webhooks.js # Webhook overview and test sends
```

Design choices:
- The web server starts before the Discord login, so the UI is up at once. API calls that need Discord return 503 until the bot is connected.
- Config changes are written to a temporary file and then renamed, so a crash never leaves a half-written `config.yaml`.
- The live log uses Server-Sent Events.
- Run history is kept in `/config/stats.json`, the last 90 runs.

## API

The web UI talks to a REST API under `/api`. Send the API key as an `X-API-Key` header, or log in first. See [Authentication and security](AUTHENTICATION.md).

With the API key, every request works on its own, also those that change something (`POST`, `PUT`, `PATCH`).

Without the API key, for example from a logged-in browser or a trusted network, requests that change something also need a CSRF token. Get one from `GET /api/auth/csrf`, then send it as an `X-CSRF-Token` header together with the `purgebot_csrf` cookie from the same response.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/config` | Full config, with secrets hidden |
| `PUT` | `/api/config` | Replace the config |
| `PATCH` | `/api/config/global` | Update global settings |
| `PATCH` | `/api/config/category/:name` | Update one category |
| `GET` | `/api/stats` | Last run and run history |
| `GET` | `/api/stats/status` | Live status: connected, running, next run |
| `POST` | `/api/cleanup/run` | Start a cleanup (`category` and `channel` optional) |
| `POST` | `/api/cleanup/dryrun` | Start a dry run (`category` and `channel` optional) |
| `POST` | `/api/cleanup/run-rule` | Run a single rule |
| `POST` | `/api/cleanup/cancel` | Stop a running cleanup |
| `POST` | `/api/cleanup/sync` | Read channels from Discord |
| `POST` | `/api/cleanup/sort` | Sort categories and channels |
| `GET` | `/api/cleanup/permissions` | Check the bot's server permissions |
| `POST` | `/api/cleanup/purge-all` | Delete and recreate a channel |
| `GET` | `/api/cleanup/resolve-channels?category=` | List channels with their Discord IDs |
| `GET` | `/api/cleanup/recovery` | List recovery snapshots |
| `POST` | `/api/cleanup/recover` | Recreate a channel from a recovery snapshot |
| `GET` | `/api/webhooks` | All webhooks on the server, grouped by category and channel |
| `POST` | `/api/config/test-webhook` | Send a test message to a Discord webhook |
| `POST` | `/api/config/test-gotify` | Send a test message to Gotify |
| `GET` | `/api/logs?date=&level=&search=&limit=` | Read log files |
| `GET` | `/api/logs/stream` | Live log stream |
| `GET` | `/healthz` | Returns `{"ok": true}` when the web server is up |

## AI assistance

PurgeBot is developed with active AI assistance (Claude, Anthropic) under human direction. Design decisions, code review, testing and releases are done by ProphetSe7en.
