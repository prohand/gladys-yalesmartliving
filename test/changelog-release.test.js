import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rollChangelog } from '../.github/scripts/changelog-release.mjs';

const SAMPLE = `# Changelog

Describe each change under \`## [Unreleased]\`.

## [Unreleased]

### Added

- Something.

[Unreleased]: https://github.com/prohand/gladys-yalesmartliving/commits/main
`;

test('the Unreleased section moves under the released version', () => {
  const rolled = rollChangelog(SAMPLE, '1.0.1', '2026-12-01');
  assert.match(
    rolled,
    /## \[Unreleased\]\n\n## \[1\.0\.1\] - 2026-12-01\n\n### Added\n\n- Something\./,
  );
  assert.match(rolled, /\[Unreleased\]: .*\/compare\/v1\.0\.1\.\.\.HEAD/);
  assert.match(rolled, /\[1\.0\.1\]: .*\/releases\/tag\/v1\.0\.1/);
});

test('a version already in the changelog is left alone', () => {
  const once = rollChangelog(SAMPLE, '1.0.1', '2026-12-01');
  assert.equal(rollChangelog(once, '1.0.1', '2026-12-02'), once);
});

test('the real changelog has an Unreleased section the workflow can roll', async () => {
  const text = await readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  assert.match(text, /^## \[Unreleased\][ \t]*$/m);
  assert.match(text, /^\[Unreleased\]: https:\/\/github\.com\/prohand\/gladys-yalesmartliving\//m);
});
