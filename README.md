# Generic Skyblock Bot

A Hypixel SkyBlock stats bot for Discord, written in TypeScript with discord.js v14.

## Setup

Requires Node.js 22+.

1. Create an application at https://discord.com/developers/applications and copy its Application ID and bot token.
2. `cp .env.example .env` and fill it in:
   - `SKYBLOCK_API_KEY` / `SKYBLOCK_API_BASE`: a SkyBlock data API that serves `/{name}` (Hypixel player) and `/{name}/skyblock` (Hypixel SkyBlock profiles) with an `apiKey` query parameter.
   - `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`: from the developer portal.
   - `DISCORD_GUILD_ID` (optional): registers commands instantly in one server instead of globally.
3. Invite the bot: `https://discord.com/oauth2/authorize?client_id=<CLIENT_ID>&scope=bot+applications.commands&permissions=0`
4. Install and run:

```sh
npm install
npm run emojis   # upload/update emojis
npm run deploy   # register slash commands
npm start
```

## Config Converter

`/convert` moves a config from SkyHanni, Skyblocker, Odin, NoammAddons, NoFrills, Firmament, SkyOcean, Feesh, SkyblockAddons or SBO into a GSM share code for `/gsm config paste`. HUD positions, shortcuts, hotkeys, inventory buttons and waypoint groups carry over.

- `/convert` with no file opens a guide: pick the mod, see which files to grab and where they are, upload them in a popup, then follow the steps to load the result. Everything is only shown to the caller.
- `/convert file1 ...` skips the guide and converts up to 5 files or zips.
- `/convert-panel` (Manage Server) posts a public Convert My Config button that opens the guide for whoever presses it.

For working on it:

- `src/convert/guide.ts` is the guide text: every mod's files, where they are and what each one carries.
- `src/convert/sources/` has one file per mod: how to recognise its files and which setting goes where.
- `src/convert/gsm-catalogue.json` is every GSM feature and setting. Every converted value is checked against it.
- `npm test` runs the converter tests. A rule pointing at a GSM setting that no longer exists fails them.
- `npm run convert -- preview/convert <files or zips> [--screen "1920x1080 gui 2"]` converts without Discord.
- `npm run catalogue` dumps the catalogue again after a mod update, and `npm run verify` imports every share code in `preview/convert` through the mod's own import. Both run a Gradle test in a mod checkout at `../generic-skyblock-mod` or `GSM_MOD_DIR`.

## For AI
- `npm run preview -- <command|all> <name> [profile|-] [view]` renders commands against live data without Discord and writes a Discord-style HTML preview to `preview/`. It flags embed limit problems with `!!`.
- `npm run typecheck`
- `npm test`

## Repos

* [generic-skyblock-mod](https://github.com/Generic-Skyblock-Inc/generic-skyblock-mod) - minecraft fabric mod for 26.2 and 26.3
* [generic-skyblock-loader](https://github.com/Generic-Skyblock-Inc/generic-skyblock-loader) - preboot auto update loader jar
* [generic-skyblock-web](https://github.com/Generic-Skyblock-Inc/generic-skyblock-web) - website and api ([genericskyblockmod.com](https://genericskyblockmod.com))
* [generic-skyblock-bot](https://github.com/Generic-Skyblock-Inc/generic-skyblock-bot) - discord skyblock stats bot
