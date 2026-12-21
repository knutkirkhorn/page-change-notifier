# page-change-notifier

> Get notified on Discord when a page changes

The bot checks rendered HTML hourly. Use `/watch` to start watching a URL, `/watching` to list pages and `/unwatch` to stop watching.

## Build and test offline

Install Bun 1.5.0 and Google Chrome, or set `PUPPETEER_EXECUTABLE_PATH` to your Chromium executable.

```sh
bun ci
bun run build:aot
./bin/page-change-notifier --dry-run
```

The standalone executable includes the bot, slash commands and SQLite. It still needs a browser. The dry run renders a local test page, checks for changes in memory and lists the bundled commands. It needs no Discord credentials and leaves `data.db` alone.

## Configure Discord

Copy [.env.example](.env.example) to `.env`. Set `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_ID` (application ID) and `DISCORD_GUILD_ID` (server ID). Register the commands once per server or after changing them:

```sh
./bin/page-change-notifier --deploy-commands
```

Set `COMMAND_WATCH_ID` to the Discord command ID for `/watch`. Start the bot with `./bin/page-change-notifier` or `bun run start`. Run it from the directory containing `.env` and `data.db`. Existing databases work without a migration.

## Docker

The image includes Chromium. Pass configuration and the database at runtime. To register commands with Docker, run `docker run --rm --env-file .env page-change-notifier --deploy-commands` after building.

```sh
docker build -t page-change-notifier .
docker run --rm --network none page-change-notifier --dry-run
```

Create an empty `data.db` on the host for the first run. Make sure the container user (`pptruser`) can write to the file. On Linux, you can set ownership for a new database with the following commands:

```sh
touch data.db
sudo chown "$(docker run --rm --entrypoint id page-change-notifier -u)" data.db
```

```sh
docker run -d --rm --name page-change-notifier \
  --env-file .env \
  --mount "type=bind,src=$PWD/data.db,dst=/usr/src/app/data.db" \
  page-change-notifier
```

## Development

```sh
bun run lint
bun run format:check
bun check
bun test
```
