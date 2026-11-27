import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import {
  buildDiscoveredDevices,
  buildStates,
  buildTransportEntries,
  deviceExternalId,
  findDevice,
  isPanel,
} from '../src/devices/index.js';
import { MODE_OPTIONS, panelIds } from '../src/devices/panel.js';
import { YALE_MODES } from '../src/yale/client.js';
import { parseDevices } from '../src/yale/parse.js';
import { sampleDevices } from './helpers/fakeYale.js';

const config = normalizeConfig();

function snapshot(overrides = {}) {
  return {
    mode: 'home',
    faults: { power: false, battery: true, tamper: false, jam: false },
    devices: parseDevices([
      ...sampleDevices(),
      { type: 'device_type.temperature_sensor', address: 'RF:77', name: 'Hall', status_temp: 19 },
    ]),
    ...overrides,
  };
}

test('nothing is published before the hub was read once', () => {
  const gladys = createFakeGladys();
  assert.deepEqual(buildDiscoveredDevices(gladys, null, config), []);
  assert.deepEqual(buildStates(gladys, null, config), []);
});

test('Gladys accepts the discovery payload', async () => {
  // The fake refuses what the host API refuses (prefix, category, type,
  // unit, NOT NULL columns): a refusal would empty the whole Discovery tab.
  const gladys = createFakeGladys();
  const devices = buildDiscoveredDevices(gladys, snapshot(), config);
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 5);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, snapshot(), config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.equal(typeof feature.name, 'string', where);
      assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), where);
      assert.ok(feature.min <= feature.max, where);
      assert.equal(typeof feature.read_only, 'boolean', where);
      assert.equal(typeof feature.has_feedback, 'boolean', where);
    }
  }
});

test('external ids are built from the radio address, never from the name', () => {
  const gladys = createFakeGladys();
  const renamed = snapshot();
  renamed.devices[0].name = 'Renamed in the app';
  const before = buildDiscoveredDevices(gladys, snapshot(), config).map((d) => d.external_id);
  const after = buildDiscoveredDevices(gladys, renamed, config).map((d) => d.external_id);
  assert.deepEqual(after, before);
  assert.ok(before.includes('ext:test-integration:door:rf-00a1b2'));
  assert.ok(before.includes('ext:test-integration:lock:rf-00c4d5'));
  assert.ok(before.includes('ext:test-integration:panel:area-1'));
});

test('the mode drop-down offers the three modes of the API', () => {
  assert.deepEqual(
    MODE_OPTIONS.map((option) => option.value),
    Object.values(YALE_MODES),
  );
});

test('the states tell the mode, the faults, the doors, the locks and the temperature', async () => {
  const gladys = createFakeGladys();
  const states = buildStates(gladys, snapshot(), config);
  const ids = panelIds(gladys, 1);
  const byId = Object.fromEntries(
    states.map((state) => [state.device_feature_external_id, state.text ?? state.state]),
  );
  assert.equal(byId[ids.feature('mode')], 'home');
  assert.equal(byId[ids.feature('battery-low')], 1);
  assert.equal(byId[ids.feature('tamper')], 0);
  // Gladys' opening sensor: 1 closed, 0 open
  assert.equal(byId['ext:test-integration:door:rf-00a1b2:opening'], 1);
  assert.equal(byId['ext:test-integration:door:rf-00a1b3:opening'], 0);
  assert.equal(byId['ext:test-integration:lock:rf-00c4d5:lock'], 1);
  assert.equal(byId['ext:test-integration:lock:rf-00c4d5:door'], 1);
  assert.equal(byId['ext:test-integration:temperature:rf-77:temperature'], 19);
  // and Gladys accepts them
  await gladys.publishStates(states);
});

test('a lock whose door is open says nothing about its bolt', () => {
  const gladys = createFakeGladys();
  const open = snapshot();
  open.devices[2].state = 'door_open';
  const states = buildStates(gladys, open, config).filter((s) =>
    s.device_feature_external_id.includes(':lock:'),
  );
  assert.deepEqual(states, [
    { device_feature_external_id: 'ext:test-integration:lock:rf-00c4d5:door', state: 0 },
  ]);
});

test('unknown states are not published', () => {
  const gladys = createFakeGladys();
  const unknown = snapshot({ mode: null, faults: null });
  unknown.devices[0].state = 'unknown';
  const ids = buildStates(gladys, unknown, config).map((s) => s.device_feature_external_id);
  assert.ok(!ids.some((id) => id.includes(':panel:')));
  assert.ok(!ids.includes('ext:test-integration:door:rf-00a1b2:opening'));
});

test('a device is found back from its external id', () => {
  const gladys = createFakeGladys();
  const snap = snapshot();
  const lock = snap.devices.find((device) => device.kind === 'lock');
  assert.equal(findDevice(gladys, snap, deviceExternalId(gladys, lock)), lock);
  assert.equal(findDevice(gladys, snap, 'ext:test-integration:lock:nope'), undefined);
  assert.equal(isPanel(gladys, config, panelIds(gladys, 1).device), true);
  assert.equal(isPanel(gladys, normalizeConfig({ area_id: 2 }), panelIds(gladys, 1).device), false);
});

test('every published device gets the cloud badge', () => {
  const gladys = createFakeGladys();
  const entries = buildTransportEntries(gladys, snapshot(), config, 'cloud');
  assert.equal(entries.length, 5);
  assert.ok(entries.every((entry) => entry.transport === 'cloud'));
});

test('the lock feature is a lock, the door features are opening sensors', () => {
  const gladys = createFakeGladys();
  const lock = buildDiscoveredDevices(gladys, snapshot(), config).find((d) =>
    d.external_id.includes(':lock:'),
  );
  assert.deepEqual(
    lock.features.map((f) => f.category),
    [DEVICE_FEATURE_CATEGORIES.LOCK, DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR],
  );
  assert.equal(lock.features[0].read_only, false);
  assert.equal(lock.features[1].read_only, true);
});
