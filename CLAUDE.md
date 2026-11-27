# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) and to human
contributors when working with code in this repository.

## What this is

A Gladys Assistant **external integration** (Node 22+, ESM, no build step, one
runtime dependency: `@gladysassistant/integration-sdk`) for a **Yale Smart
Living** alarm: the alarm panel (mode, hub health), door contacts, Yale smart
locks and temperature sensors, all read and driven through the **Yale cloud**
(no local API exists). Requires Gladys 5.3+. Scene triggers (mode changed, door,
lock, hub fault), scene actions (set mode, lock, unlock, read now) and a "Yale
alarm" widget. Started from the official
[JavaScript template](https://github.com/GladysAssistant/integration-template-js);
the CI / release workflows are the ones of `prohand/gladys-devmel`.

## Commands

```bash
npm install
npm test                                    # node --test (built-in runner)
node --test test/client.test.js             # one file
node --test --test-name-pattern "unlock"    # tests whose name matches
npm run lint                                # eslint .
npm run format:check                        # prettier --check . (CI gate)
npm run format                              # prettier --write .
npx github:GladysAssistant/integration-store --skip-image-check .   # store checks
```

CI runs `format:check`, `lint`, `test` on Node 22 and 24, plus the store
admission checks and a Docker build on pull requests. Releases: **Actions →
Release** only (bumps `package.json`, manifest `version` + `docker_image`,
rolls `CHANGELOG.md`, tags, builds, publishes the GitHub Release).

## Architecture

```
index.js                    SDK bootstrap only: wireIntegration(), shutdown, connect()
src/integration.js          every SDK handler, registered before connect()
src/config.js               DEFAULT_CONFIG (mirrors the manifest defaults) + normalization
src/i18n.js, src/messages.js  { en, fr, de, es } texts
src/yale/client.js          Yale cloud HTTP client: OAuth2 login/refresh, endpoints, errors
src/yale/parse.js           raw API answers -> plain model (the ONLY file knowing API field names)
src/yale/hub.js             snapshot + refresh loop + orders (setMode, lock, unlock)
src/sync.js                 snapshot -> Gladys (devices, changed states, events, badge, status)
src/devices/                one file per device type (panel, doorContact, lock, temperature)
src/capabilities/scenes.js  scene triggers (diff of two snapshots) + scene action handlers
src/capabilities/widget.js  "yale_alarm" dashboard widget
src/connection.js           "Test the connection" action
test/helpers/fakeYale.js    in-memory Yale cloud behind an injected fetch
test/helpers/harness.js     whole integration on the SDK fake Gladys + manual timers
```

### Invariants worth knowing

- **External ids are forever**: `gladys.externalIds(type, platformId)`, with
  `platformId` the radio address of the device (`address`, lowercased, `[a-z0-9-]`),
  the panel being `panel:area-<area>`. Never a name. Same for every key users
  store: config keys, action, trigger, scene action, widget, feature keys.
- **One refresh loop for the whole hub** (`hub.js`), not one Gladys poll per
  device: no `poll_frequency` is published. States go through
  `publishChangedStates` (30 min heartbeat); the device list is only
  re-published when it changes.
- **Every feature declares `name`, `min`, `max`, `read_only`, `has_feedback`**
  (NOT NULL in Gladys); a text feature is `0`/`0`.
- **Opening sensors: 1 = closed, 0 = open** (Gladys convention). Lock: 1 =
  locked. A lock with its door open publishes no bolt state.
- **Scene events fire on transitions only**, never on the first snapshot, and
  carry `origin` (`gladys` after an order of Gladys, `yale` otherwise) so a
  scene can avoid looping on its own orders. `data` holds only declared keys.
- **Unlocking needs `lock_pin_code`**; without it the cloud is never called.
- **After a refused password, wait 5 min** (`AUTH_RETRY_MS`): the Yale cloud
  locks accounts that keep failing.
- **Secrets**: the password, the PIN and the tokens never reach a log line or
  an error message (tests check it). Only https hosts from `/services/`.
- **Widget buttons are off by default** (`show_controls`), confirmed, and the
  handler re-checks the setting.
- **The container rootfs is read-only**: write only under `/data` (nothing is
  written today).
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json` / the manifest, nor the `docker_image` tag, by hand.
- **Changelog**: every user-visible change adds a line under `## [Unreleased]`
  in `CHANGELOG.md` (`### Added`, `Changed`, `Fixed`, `Removed`, `Security`).
  Never write a version heading.

### Manifest

`test/manifest.test.js` keeps `gladys-assistant-integration.json` in sync with
the code: config defaults, action / trigger / scene action / widget keys and
their options, `transports: ["cloud"]`, `countries`, `keywords`, categories,
`gladys_version >=5.3.0` (needed by `keywords` / `countries`), and every text in
`en`, `fr`, `de` and `es`. Change both sides together.

## Testing

No network, no hardware: `test/helpers/fakeYale.js` plays the Yale cloud behind
an injected `fetch`, and `test/helpers/harness.js` wires the whole integration
on `createFakeGladys()` from `@gladysassistant/integration-sdk/testing`, with
timers the test runs by hand.

## Conventions

Prettier formats, ESLint catches mistakes. Comments explain **why**, in
English. User-facing text is `{ en, fr, de, es }`; user docs in `docs/en.md`,
`docs/fr.md`, `docs/de.md` and `docs/es.md`, kept in sync.
