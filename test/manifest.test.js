// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The store indexer validates the manifest's shape, but nothing there knows
// which handlers the code registers: these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, MAX_REFRESH_SECONDS, MIN_REFRESH_SECONDS } from '../src/config.js';
import {
  ORIGINS,
  SCENE_ACTIONS,
  SCENE_ACTION_HANDLERS,
  SCENE_TRIGGERS,
} from '../src/capabilities/scenes.js';
import { ALARM_WIDGET } from '../src/capabilities/widget.js';
import { MODE_OPTIONS } from '../src/devices/panel.js';
import { LANGUAGES } from '../src/i18n.js';
import { YALE_MODES } from '../src/yale/client.js';
import { FAULTS } from '../src/yale/parse.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(await read('../gladys-assistant-integration.json'));
const pkg = JSON.parse(await read('../package.json'));
const wiring = await read('../src/integration.js');

test('the version is the same everywhere, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.docker_image, `ghcr.io/prohand/gladys-yalesmartliving:${pkg.version}`);
});

test('the name and the description fit what the store allows', () => {
  assert.ok(manifest.name.length >= 3 && manifest.name.length <= 30);
  for (const language of LANGUAGES) {
    const { length } = manifest.description[language];
    assert.ok(length >= 10 && length <= 100, `description.${language}: ${length} characters`);
  }
});

test('the Yale cloud is the only transport', () => {
  assert.deepEqual(manifest.transports, ['cloud']);
});

test('the countries are unique upper-case ISO codes, at most 20', () => {
  const { countries } = manifest;
  assert.ok(Array.isArray(countries) && countries.length >= 1 && countries.length <= 20);
  assert.equal(new Set(countries).size, countries.length);
  for (const country of countries) {
    assert.match(country, /^[A-Z]{2}$/);
  }
});

test('the search keywords follow the store rules', () => {
  const { keywords } = manifest;
  assert.ok(Array.isArray(keywords) && keywords.length >= 1 && keywords.length <= 10);
  const normalized = keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.equal(new Set(normalized).size, keywords.length, 'keywords must be unique');
  for (const keyword of normalized) {
    assert.ok(keyword.length >= 2 && keyword.length <= 30, `keyword "${keyword}"`);
  }
});

const CATEGORIES = [
  'climate',
  'lighting',
  'energy',
  'security',
  'multimedia',
  'appliances',
  'environment',
  'protocols',
  'network',
  'notifications',
  'assistants',
  'services',
  'transport',
  'vehicles',
  'servers',
  'leisure',
];

test('the categories stay inside the vocabulary the store indexes', () => {
  const { categories } = manifest;
  assert.ok(categories.length >= 1 && categories.length <= 3);
  for (const category of categories) {
    assert.ok(CATEGORIES.includes(category), `unknown category "${category}"`);
  }
});

test('the Gladys floor covers every field the manifest declares', () => {
  // widgets and scenes need 5.1, keywords and countries 5.3
  assert.equal(manifest.gladys_version, '>=5.3.0');
});

test('config_schema defaults stay consistent with DEFAULT_CONFIG', () => {
  for (const field of manifest.config_schema) {
    if (field.type === 'section') {
      assert.ok(!(field.key in DEFAULT_CONFIG), `section ${field.key} stores no value`);
      continue;
    }
    assert.ok(field.key in DEFAULT_CONFIG, `config key "${field.key}" unknown to the code`);
    if (field.default !== undefined) {
      assert.equal(DEFAULT_CONFIG[field.key], field.default, field.key);
    }
  }
  const refresh = manifest.config_schema.find((field) => field.key === 'refresh_interval');
  assert.equal(refresh.min, MIN_REFRESH_SECONDS);
  assert.equal(refresh.max, MAX_REFRESH_SECONDS);
});

test('the password and the PIN code are secrets', () => {
  for (const key of ['password', 'lock_pin_code']) {
    assert.equal(manifest.config_schema.find((field) => field.key === key).type, 'secret', key);
  }
});

test('every manifest action is registered', () => {
  for (const action of manifest.actions) {
    assert.match(wiring, new RegExp(`onAction\\('${action.key}'`), action.key);
  }
});

test('the scene triggers the code fires are the ones the manifest declares', () => {
  assert.deepEqual(
    manifest.scene_triggers.map((trigger) => trigger.key).sort(),
    Object.values(SCENE_TRIGGERS).sort(),
  );
  const options = (triggerKey, fieldKey) =>
    manifest.scene_triggers
      .find((trigger) => trigger.key === triggerKey)
      .fields.find((field) => field.key === fieldKey)
      .options.map((option) => option.value)
      .sort();
  assert.deepEqual(
    options(SCENE_TRIGGERS.ALARM_MODE_CHANGED, 'mode'),
    Object.values(YALE_MODES).sort(),
  );
  assert.deepEqual(
    options(SCENE_TRIGGERS.ALARM_MODE_CHANGED, 'origin'),
    Object.values(ORIGINS).sort(),
  );
  assert.deepEqual(options(SCENE_TRIGGERS.PANEL_FAULT, 'fault'), Object.keys(FAULTS).sort());
});

test('every scene action has a handler, and the mode choices are the API ones', () => {
  assert.deepEqual(
    manifest.scene_actions.map((action) => action.key).sort(),
    Object.values(SCENE_ACTIONS).sort(),
  );
  assert.deepEqual(Object.keys(SCENE_ACTION_HANDLERS).sort(), Object.values(SCENE_ACTIONS).sort());
  const modes = manifest.scene_actions
    .find((action) => action.key === SCENE_ACTIONS.SET_ALARM_MODE)
    .fields[0].options.map((option) => option.value);
  assert.deepEqual(
    modes,
    MODE_OPTIONS.map((option) => option.value),
  );
});

test('the widget is the one the code serves', () => {
  assert.deepEqual(
    manifest.widgets.map((widget) => widget.key),
    [ALARM_WIDGET],
  );
  assert.match(wiring, /onWidgetGet\(ALARM_WIDGET/);
  assert.match(wiring, /onWidgetAction\(ALARM_WIDGET/);
  const controls = manifest.widgets[0].settings.find((s) => s.key === 'show_controls');
  assert.equal(controls.default, false, 'the arm/disarm buttons stay off by default');
});

test('every key is snake_case and dynamic selects carry no options', () => {
  const fields = [
    ...manifest.config_schema,
    ...manifest.actions.flatMap((action) => action.fields ?? []),
    ...manifest.widgets.flatMap((widget) => widget.settings ?? []),
    ...manifest.scene_triggers.flatMap((trigger) => trigger.fields ?? []),
    ...manifest.scene_actions.flatMap((action) => action.fields ?? []),
  ];
  for (const field of fields) {
    assert.match(field.key, /^[a-z0-9_]+$/, field.key);
    if (field.source !== undefined) {
      assert.equal(field.source, 'devices');
      assert.equal(field.options, undefined, field.key);
    }
    if (field.placeholder !== undefined) {
      assert.ok(['string', 'number', 'secret'].includes(field.type), field.key);
    }
  }
});

/** Every multi-language object of the manifest, with where it sits. */
function multiLanguageTexts(node, path = 'manifest') {
  if (Array.isArray(node)) {
    return node.flatMap((child, index) => multiLanguageTexts(child, `${path}[${index}]`));
  }
  if (node === null || typeof node !== 'object') {
    return [];
  }
  const keys = Object.keys(node);
  if (keys.includes('en') && keys.every((key) => /^[a-z]{2}$/.test(key))) {
    return [{ path, text: node }];
  }
  return keys.flatMap((key) => multiLanguageTexts(node[key], `${path}.${key}`));
}

test('every multi-language text of the manifest carries en, fr, de and es', () => {
  const texts = multiLanguageTexts(manifest);
  assert.ok(texts.length > 50, `only ${texts.length} texts found`);
  for (const { path, text } of texts) {
    assert.deepEqual(Object.keys(text).sort(), [...LANGUAGES].sort(), `${path}: languages`);
    for (const language of LANGUAGES) {
      assert.ok(text[language].trim().length > 0, `${path}.${language} is empty`);
    }
  }
});

test('the per-language length limits of the store hold', () => {
  for (const widget of manifest.widgets) {
    for (const language of LANGUAGES) {
      assert.ok(widget.label[language].length <= 30, `widget label ${language}`);
      assert.ok(widget.description[language].length <= 100, `widget description ${language}`);
    }
  }
  for (const section of manifest.config_schema.filter((field) => field.type === 'section')) {
    for (const language of LANGUAGES) {
      assert.ok(section.description[language].length <= 1000, `section ${language}`);
    }
  }
});

test('the user documentation exists in every language', async () => {
  for (const language of LANGUAGES) {
    const text = await read(`../docs/${language}.md`);
    assert.ok(text.length >= 300, `docs/${language}.md is too short`);
  }
});
