import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS, SCENE_TRIGGERS, sceneEventsBetween } from '../src/capabilities/scenes.js';
import { parseDevices } from '../src/yale/parse.js';
import { CONFIG, startIntegration } from './helpers/harness.js';
import { sampleDevices } from './helpers/fakeYale.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const LOCK = 'ext:test-integration:lock:rf-00c4d5';

function snapshot(change = () => {}) {
  const snap = {
    mode: 'disarm',
    faults: { power: false, battery: false, tamper: false, jam: false },
    devices: parseDevices(sampleDevices()),
  };
  change(snap);
  return snap;
}

test('no event on the first snapshot, nor when nothing changed', () => {
  const gladys = createFakeGladys();
  assert.deepEqual(sceneEventsBetween(gladys, null, snapshot()), []);
  assert.deepEqual(sceneEventsBetween(gladys, snapshot(), snapshot()), []);
});

test('one event per transition, with the origin of the change', () => {
  const gladys = createFakeGladys();
  const after = snapshot((snap) => {
    snap.mode = 'arm';
    snap.devices[1].state = 'closed';
    snap.devices[2].state = 'unlocked';
    snap.faults.power = true;
  });
  const events = sceneEventsBetween(gladys, snapshot(), after, 'gladys');
  assert.deepEqual(
    events.map((event) => event.key),
    [
      SCENE_TRIGGERS.ALARM_MODE_CHANGED,
      SCENE_TRIGGERS.DOOR_STATE_CHANGED,
      SCENE_TRIGGERS.LOCK_STATE_CHANGED,
      SCENE_TRIGGERS.PANEL_FAULT,
    ],
  );
  assert.equal(events[0].data.origin, 'gladys');
  assert.deepEqual(events[3].data, { fault: 'power' });
});

test('a lock door opening is a door event, not a lock event', () => {
  const gladys = createFakeGladys();
  const after = snapshot((snap) => {
    snap.devices[2].state = 'door_open';
  });
  assert.deepEqual(sceneEventsBetween(gladys, snapshot(), after), [
    {
      key: SCENE_TRIGGERS.DOOR_STATE_CHANGED,
      data: { device: LOCK, device_name: 'Doorman', state: 'open' },
    },
  ]);
});

test('a fault that goes away fires nothing', () => {
  const gladys = createFakeGladys();
  const before = snapshot((snap) => {
    snap.faults.jam = true;
  });
  assert.deepEqual(sceneEventsBetween(gladys, before, snapshot()), []);
});

test('every event carries only keys its trigger declares', () => {
  const gladys = createFakeGladys();
  const after = snapshot((snap) => {
    snap.mode = 'home';
    snap.devices[0].state = 'open';
    snap.devices[2].state = 'unlocked';
    snap.faults.tamper = true;
  });
  const events = sceneEventsBetween(gladys, snapshot(), after);
  for (const { key, data } of events) {
    const trigger = manifest.scene_triggers.find((candidate) => candidate.key === key);
    assert.ok(trigger, `trigger ${key} is declared`);
    const declared = new Set([
      ...(trigger.fields ?? []).map((field) => field.key),
      ...(trigger.variables ?? []).map((variable) => variable.key),
    ]);
    for (const dataKey of Object.keys(data)) {
      assert.ok(declared.has(dataKey), `${key}: "${dataKey}" is not declared`);
    }
    // the filter values the core compares are among the declared options
    for (const field of trigger.fields ?? []) {
      if (field.options && data[field.key] !== undefined) {
        assert.ok(
          field.options.some((option) => option.value === data[field.key]),
          `${key}.${field.key}: "${data[field.key]}" is not an option`,
        );
      }
    }
  }
});

test('set_alarm_mode changes the mode and says so', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.SET_ALARM_MODE, { mode: 'arm' });
  assert.deepEqual(ack.data.outputs, { done: true, mode: 'arm' });
  assert.equal(cloud.mode, 'arm');
});

test('a refused order is an output, not a failure', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  cloud.nextOrderCode = '009';
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.SET_ALARM_MODE, { mode: 'arm' });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, { done: false, mode: 'disarm' });
});

test('lock_door and unlock_door drive the chosen lock only', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  let ack = await gladys.fake.sceneAction(SCENE_ACTIONS.UNLOCK_DOOR, { device: LOCK });
  assert.deepEqual(ack.data.outputs, { done: true });
  assert.equal(cloud.devices[2].minigw_lock_status, '34');
  ack = await gladys.fake.sceneAction(SCENE_ACTIONS.LOCK_DOOR, { device: LOCK });
  assert.deepEqual(ack.data.outputs, { done: true });
  // a door contact is not a lock
  ack = await gladys.fake.sceneAction(SCENE_ACTIONS.LOCK_DOOR, {
    device: 'ext:test-integration:door:rf-00a1b2',
  });
  assert.deepEqual(ack.data.outputs, { done: false });
});

test('unlock_door without a PIN code answers done: false', async () => {
  const { gladys, timers } = await startIntegration({ config: { ...CONFIG, lock_pin_code: '' } });
  await timers.runAll();
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.UNLOCK_DOOR, { device: LOCK });
  assert.deepEqual(ack.data.outputs, { done: false });
});

test('refresh_status reads the hub and counts', async () => {
  const { gladys, cloud } = await startIntegration();
  cloud.mode = 'home';
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.REFRESH_STATUS);
  assert.deepEqual(ack.data.outputs, { mode: 'home', open_doors: 1, unlocked_locks: 0 });
});

test('every action output is declared in the manifest', async () => {
  const { gladys, timers } = await startIntegration();
  await timers.runAll();
  const fields = {
    [SCENE_ACTIONS.SET_ALARM_MODE]: { mode: 'home' },
    [SCENE_ACTIONS.LOCK_DOOR]: { device: LOCK },
    [SCENE_ACTIONS.UNLOCK_DOOR]: { device: LOCK },
    [SCENE_ACTIONS.REFRESH_STATUS]: {},
  };
  for (const action of manifest.scene_actions) {
    const ack = await gladys.fake.sceneAction(action.key, fields[action.key]);
    assert.deepEqual(
      Object.keys(ack.data.outputs).sort(),
      action.outputs.map((output) => output.key).sort(),
      action.key,
    );
  }
});
