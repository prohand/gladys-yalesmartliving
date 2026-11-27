import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCredentials, normalizeConfig } from '../src/config.js';

test('an empty config gets the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
});

test('numbers typed as strings are read, and kept within bounds', () => {
  const config = normalizeConfig({ area_id: '2', refresh_interval: '5' });
  assert.equal(config.area_id, 2);
  assert.equal(config.refresh_interval, 30);
  assert.equal(normalizeConfig({ refresh_interval: 99999 }).refresh_interval, 3600);
  assert.equal(normalizeConfig({ refresh_interval: 'abc' }).refresh_interval, 60);
  assert.equal(normalizeConfig({ area_id: '' }).area_id, 1);
});

test('spaces around the e-mail and inside the PIN are dropped', () => {
  const config = normalizeConfig({ username: ' me@example.com ', lock_pin_code: ' 12 34 ' });
  assert.equal(config.username, 'me@example.com');
  assert.equal(config.lock_pin_code, '1234');
});

test('credentials are needed', () => {
  assert.equal(hasCredentials(normalizeConfig()), false);
  assert.equal(hasCredentials(normalizeConfig({ username: 'a@b.c', password: 'x' })), true);
});
