import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, localize, pick } from '../src/i18n.js';
import { DOOR_LABELS, FAULT_LABELS, LOCK_LABELS, MODE_LABELS } from '../src/messages.js';

test('pick falls back to English', () => {
  assert.equal(pick('it', { en: 'Hello', fr: 'Bonjour' }), 'Hello');
  assert.equal(pick('fr', { en: 'Hello', fr: 'Bonjour' }), 'Bonjour');
});

test('localize builds one text per language', () => {
  assert.deepEqual(Object.keys(localize((language) => language)), LANGUAGES);
});

test('every label exists in every language', () => {
  for (const labels of [MODE_LABELS, DOOR_LABELS, LOCK_LABELS, FAULT_LABELS]) {
    for (const text of Object.values(labels)) {
      assert.deepEqual(Object.keys(text).sort(), [...LANGUAGES].sort());
    }
  }
});
