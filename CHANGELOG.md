# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.2] - 2026-12-22

- Maintenance release, no functional change.

## [1.0.1] - 2026-11-27

### Added

- First version of the Yale Smart Living integration, through the Yale cloud.
- Alarm panel: alarm mode (disarmed / armed home / armed away) that Gladys can
  change, hub battery low and tamper.
- Door contacts (open / closed), smart locks (lock and unlock, door state) and
  temperature sensors.
- "Test the connection" button in the Configuration screen.
- Scene triggers: alarm mode changed, door opened or closed, lock locked or
  unlocked, hub fault (with the origin of the change: Gladys or Yale).
- Scene actions: set the alarm mode, lock a lock, unlock a lock, read the alarm
  now.
- "Yale alarm" dashboard widget, with optional arm / disarm buttons (off by
  default, with confirmation).
- English, French, German and Spanish user documentation and texts.
- CI (format, lint, tests on Node 22 and 24, store checks, Docker build),
  Release, multi-arch build and GitHub Release workflows, Dependabot.

[Unreleased]: https://github.com/prohand/gladys-yalesmartliving/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/prohand/gladys-yalesmartliving/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/prohand/gladys-yalesmartliving/releases/tag/v1.0.1
