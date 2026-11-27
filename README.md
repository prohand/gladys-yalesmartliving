# Yale Smart Living — Gladys Assistant integration

External integration connecting [Gladys Assistant](https://gladysassistant.com)
to a **Yale Smart Living** alarm (Sync Smart Home Alarm / Smart Home Alarm hubs
managed with the _Yale Smart Living_ app): arm and disarm it, follow its door
contacts, lock and unlock the Yale smart locks paired to the hub.

Built on the official
[JavaScript integration template](https://github.com/GladysAssistant/integration-template-js)
and the SDK
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
Requires **Gladys 5.3.0 or later**.

User documentation: [English](./docs/en.md) · [Français](./docs/fr.md) ·
[Deutsch](./docs/de.md) · [Español](./docs/es.md).

## What it does

| Yale device           | Gladys features                                                      |
| --------------------- | -------------------------------------------------------------------- |
| Alarm hub (one area)  | Alarm mode (`text` select: disarm / home / arm), battery low, tamper |
| Door contact          | Opening sensor                                                       |
| Smart lock (Doorman…) | Lock (controllable), door opening sensor                             |
| Temperature accessory | Temperature (°C)                                                     |

On top of the devices (Gladys 5.1+, `src/capabilities/`):

| Capability     | Keys                                                                            |
| -------------- | ------------------------------------------------------------------------------- |
| Scene triggers | `alarm_mode_changed`, `door_state_changed`, `lock_state_changed`, `panel_fault` |
| Scene actions  | `set_alarm_mode`, `lock_door`, `unlock_door`, `refresh_status`                  |
| Widget         | `yale_alarm` — status list, optional arm/disarm buttons (off by default)        |

## How it talks to the hardware

One transport, declared in the manifest: **cloud**. The Yale hub has no local
API; the integration uses the same cloud as the Yale Smart Living app
(`https://mob.yalehomesystem.co.uk/yapi`), as the community clients do
(OAuth2 password grant, then `device_status`, `panel/mode`, `panel/status`,
`panel/device_control`, `minigw/unlock`). One refresh loop reads the whole hub
every `refresh_interval` seconds (60 by default) and publishes what changed.

## Project structure

```
.
├─ index.js                          # SDK bootstrap (no Yale logic)
├─ src/
│  ├─ integration.js                 # every SDK handler
│  ├─ yale/                          # cloud client, parser, hub (loop + orders)
│  ├─ devices/                       # one file per device type
│  ├─ capabilities/                  # scenes + widget (Gladys 5.1+)
│  ├─ sync.js                        # snapshot -> Gladys
│  ├─ connection.js                  # "Test the connection"
│  ├─ config.js, i18n.js, messages.js
├─ docs/{en,fr,de,es}.md             # user documentation (re-hosted by Gladys)
├─ test/                             # node --test, fake Gladys + fake Yale cloud
├─ gladys-assistant-integration.json # manifest
├─ Dockerfile                        # Node 24 Alpine, non-root, read-only ready
├─ CHANGELOG.md · CLAUDE.md · SECURITY.md
└─ .github/                          # CI, Release, build, GitHub releases, Dependabot
```

## Development

```bash
npm install
npm test
npm run lint
npm run format:check
```

Run it against a Gladys instance:

```bash
GLADYS_HOST_API_URL="http://localhost:1443" \
GLADYS_INTEGRATION_TOKEN="<token>" \
GLADYS_INTEGRATION_SELECTOR="yale-smart-living" \
LOG_LEVEL=debug \
npm start
```

Validate like the store indexer:

```bash
npx github:GladysAssistant/integration-store --skip-image-check .
```

## Release

1. Describe the changes under `## [Unreleased]` in [`CHANGELOG.md`](CHANGELOG.md).
2. **Actions → Release → Run workflow**, pick `patch`, `minor` or `major`.

The workflow bumps the version everywhere, rolls the changelog, pushes the
`vX.Y.Z` tag, builds the `linux/amd64` + `linux/arm64` image to
`ghcr.io/prohand/gladys-yalesmartliving`, publishes the GitHub Release and runs
the store admission checks. Add the GitHub topic `gladys-assistant-integration`
to the repository so the store indexes it.

## Disclaimer

Not affiliated with, made nor endorsed by Yale or ASSA ABLOY. "Yale" and "Yale
Smart Living" are trademarks of their owners.

## License

Apache-2.0
