# PurgeBot

![GitHub Release](https://img.shields.io/github/v/release/ProphetSe7en/purgebot?label=latest) ![GitHub last commit](https://img.shields.io/github/last-commit/ProphetSe7en/purgebot/main?label=last%20commit)

A Discord bot that deletes old messages on a schedule, with retention per category and channel set in a web UI.

PurgeBot is made for servers with many channels where notifications pile up, such as Radarr, Sonarr and other homelab alerts. You decide how long messages stay in each category or channel, and PurgeBot removes the older ones every night or when you click Run.

| Overview | Cleanup |
|----------|---------|
| ![Overview](docs/images/overview.png) | ![Cleanup](docs/images/cleanup.png) |

| Sync | Statistics |
|------|-----------|
| ![Sync](docs/images/sync.png) | ![Statistics](docs/images/statistics.png) |

> **Deleted messages cannot be recovered.** Discord has no recycle bin. A new install starts in dry-run mode, which only shows what would be deleted. Check the dry-run results before you turn on live cleanup. PurgeBot only touches channels that are listed in its config, but a wrong setting can still delete messages you wanted to keep.

## Features

- **Retention per category and channel:** set how many days messages stay. A channel setting wins over its category, and a category wins over the global default. A channel can also be set to never be cleaned. Change several categories at once.
- **Rules:** keep or delete messages based on what they contain. Match on a word, a regular expression, a link, an attachment, an image, a mention, a reply, a specific user, any bot or pinned messages.
- **See why each message was deleted:** run results list every message with the rule or retention setting that removed it. Each channel also shows how long it took, how much of that was waiting on Discord, and a plain explanation when something needs attention.
- **Dry run:** see exactly what would be deleted before anything is removed. Each rule also has its own Run button for a one-off test.
- **Schedule or run by hand:** run cleanup on a cron schedule in your own time zone, or start it by hand for everything, one category or one channel. Results appear channel by channel, and a Stop button works from any page.
- **Messages older than 14 days:** Discord only bulk-deletes messages up to 14 days old. PurgeBot removes older ones one at a time and shows how many are still waiting.
- **Purge All:** clear a channel completely by deleting and recreating it. Webhooks and permissions are recreated, and a recovery snapshot is kept.
- **Finds new channels:** new categories and channels on your server are added to the config automatically, switched off until you enable them.
- **Sorting:** sort categories and channels alphabetically, with chosen categories pinned to a fixed position.
- **Webhook overview:** see every webhook on the server, grouped by category and channel.
- **Notifications:** cleanup summaries and new-channel alerts to Discord webhooks and Gotify.
- **Statistics and logs:** deletion history charts, top channels, and a live log in the browser.
- **Login and API key:** a login page, trusted networks, protection against password guessing, an audit log and an API key for scripts. See [Authentication and security](docs/AUTHENTICATION.md).

## Quick start

### 1. Create the Discord bot

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and click **New Application**. Give it a name, for example PurgeBot.
2. On the **Bot** page, click **Reset Token** and copy the token. This is your `DISCORD_TOKEN`.
3. Leave all **Privileged Gateway Intents** off. PurgeBot does not need Message Content, Server Members or Presence.
4. On **OAuth2 > URL Generator**, tick the `bot` scope and the permissions for the features you use (table below). Do not tick Administrator.
5. Open the generated link, pick your server and authorize.

To find your `GUILD_ID`, turn on Developer Mode in Discord (Settings > Advanced), right-click your server name and click **Copy Server ID**.

| Feature | View Channels | Read Message History | Manage Messages | Manage Channels | Manage Webhooks | Manage Roles |
|---------|:---:|:---:|:---:|:---:|:---:|:---:|
| **Cleanup** | ✓ | ✓ | ✓ | | | |
| **Sync** | ✓ | | | | | |
| **Purge All** | ✓ | | | ✓ | ✓ | ✓ |
| **Webhook overview** | ✓ | | | | ✓ | |
| **Sorting** | ✓ | | | ✓ | | |

Manage Roles is only needed if Purge All should copy the channel permissions to the new channel.

After inviting the bot, click **Check Permissions** under **Settings > Discord Tools** to see which features its server permissions allow.

### 2. Start the container

#### Unraid

Search for **purgebot** in the Apps tab and click Install. Fill in `DISCORD_TOKEN` and `GUILD_ID`.

#### Docker

Images are built for amd64 and arm64.

```bash
docker run -d \
  --name purgebot \
  --restart unless-stopped \
  -p 3050:3050 \
  -e DISCORD_TOKEN=your_bot_token \
  -e GUILD_ID=your_server_id \
  -e TZ=Europe/London \
  -v /path/to/config:/config \
  ghcr.io/prophetse7en/purgebot:latest
```

#### Docker Compose

```yaml
services:
  purgebot:
    image: ghcr.io/prophetse7en/purgebot:latest
    container_name: purgebot
    restart: unless-stopped
    ports:
      - "3050:3050"
    environment:
      - DISCORD_TOKEN=your_bot_token
      - GUILD_ID=your_server_id
      - TZ=Europe/London
    volumes:
      - ./purgebot-config:/config
```

### 3. First run

1. Open `http://your-host:3050`. The web UI is ready before the bot has connected to Discord.
2. Wait for the green **Connected** badge at the top.
3. On the **Sync** page, click **Sync Channels** to read your categories and channels.
4. On **Overview**, enable the categories you want cleaned and set how many days to keep.
5. Click **Dry Run** and check the results.
6. When the results look right, turn off dry run under **Settings > Cleanup**.

To update, click the PurgeBot icon in the Unraid Docker tab and choose **Force Update**, or pull the new image with Docker.

## Configuration

### Environment variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DISCORD_TOKEN` | Yes | | Bot token from the Discord Developer Portal. It is only read from the environment and never written to disk. |
| `GUILD_ID` | Yes | | Your Discord server ID. The bot leaves any other server it is added to. |
| `TZ` | No | `UTC` | Time zone for the schedule and the logs. |
| `PUID` | No | `99` | User ID that owns the files in `/config`. |
| `PGID` | No | `100` | Group ID that owns the files in `/config`. |
| `UMASK` | No | `002` | Permissions for new files. |
| `AUTH_REQUIRED` | No | `disabled_for_local_addresses` | `enabled` asks everyone to log in. The default lets visitors on your local network in without a password. |
| `TRUSTED_NETWORKS` | No | Local network ranges | Networks that skip the login. Set here, the value is locked in the web UI. |
| `TRUSTED_PROXIES` | No | | Reverse proxies whose forwarded client address PurgeBot trusts. |

More about login, the API key and the audit log in [Authentication and security](docs/AUTHENTICATION.md).

### Volumes and ports

| Path or port | Purpose |
|--------------|---------|
| `/config` | Settings, logs, statistics and recovery snapshots |
| `3050` | Web UI |

### The config file

Everything can be set in the web UI. The settings are stored in `/config/config.yaml`, which you can also edit by hand. PurgeBot reads the file again before each run, so no restart is needed.

```yaml
schedule: "0 2 * * *"    # Every day at 02:00
globalDefault: 7          # Keep messages for 7 days unless a category or channel says otherwise
dryRun: true              # Only show what would be deleted

categories:
  Radarr:
    enabled: true
    default: 7            # Keep messages in this category for 7 days
    _channels:
      - grab              # Uses the category setting
      - upgrade: 3        # Keep for 3 days
      - corruption: -1    # Never clean this channel
```

Retention values: a number of days, `0` to delete everything, or `-1` to never delete. The order is channel, then category, then `globalDefault`.

## How it works

**Each run.** PurgeBot first checks your server for new categories and channels and adds them to the config, switched off. Then it goes through every enabled channel, applies the rules, and deletes messages older than the retention setting. When a run finishes, a summary goes to your notification webhook.

**Rules.** A rule says keep or delete, and has one or more conditions. Rules can be set for the whole server, for a category, or for specific channels. The most specific level that matches a message decides. On the same level, keep wins over delete. Pinned messages are skipped unless a rule says otherwise, or you turn off **Skip Pinned Messages** in Settings.

**After a scheduled run.** A scheduled live run also updates the channel list, including channels that were removed from Discord. If you turn them on, it can scan the server's webhooks and sort categories and channels.

**Health check.** The container reports itself unhealthy if the bot process has stopped for 15 minutes.

## Support

- **Discord:** [#prophetse7en-apps](https://discord.com/channels/492590071455940612/1486391669384417300) on the [TRaSH-Guides Discord](https://trash-guides.info/discord), under Community Apps.
- **Bugs and feature requests:** [GitHub issues](https://github.com/prophetse7en/purgebot/issues).
- **Security issues:** see [SECURITY.md](SECURITY.md).

## Development

PurgeBot is developed with active AI assistance (Claude, Anthropic) under human direction. Design decisions, code review, testing on a real Discord server, and releases are done by ProphetSe7en. Issues and pull requests are reviewed by a person. See [Development notes](docs/DEVELOPMENT.md) for the API, building from source and the code layout.

## Sponsoring

PurgeBot is free and open source. If you like it and want to support its development, you can sponsor it on [GitHub Sponsors](https://github.com/sponsors/ProphetSe7en) or [Ko-fi](https://ko-fi.com/prophetse7en), once or monthly. Thank you either way.

## License

[MIT](LICENSE). The software is provided as is, without warranty. You are responsible for the messages it deletes on your server.
