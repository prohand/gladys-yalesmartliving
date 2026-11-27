import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_KINDS,
  DOOR_STATES,
  LOCK_STATES,
  parseDevice,
  parseDevices,
  parseDoorState,
  parseFaults,
  parseLockState,
  parseMode,
  platformIdOf,
} from '../src/yale/parse.js';
import { sampleDevices } from './helpers/fakeYale.js';

test('door contacts read open and closed', () => {
  assert.equal(parseDoorState({ status1: 'device_status.dc_open' }), DOOR_STATES.OPEN);
  assert.equal(parseDoorState({ status1: 'device_status.dc_close' }), DOOR_STATES.CLOSED);
  assert.equal(parseDoorState({ status1: '', status_open: ['device_status.dc_open'] }), 'open');
  assert.equal(parseDoorState({ status1: '' }), DOOR_STATES.UNKNOWN);
  assert.equal(parseDoorState({}), DOOR_STATES.UNKNOWN);
});

test('locks read the bit field first, then status1', () => {
  // bit 4 = door closed, bit 0 = bolt thrown
  assert.equal(parseLockState({ minigw_lock_status: '35' }), LOCK_STATES.LOCKED);
  assert.equal(parseLockState({ minigw_lock_status: '34' }), LOCK_STATES.UNLOCKED);
  assert.equal(parseLockState({ minigw_lock_status: '20' }), LOCK_STATES.DOOR_OPEN);
  assert.equal(parseLockState({ minigw_lock_status: '', status1: 'device_status.lock' }), 'locked');
  assert.equal(parseLockState({ status1: 'device_status.unlock' }), LOCK_STATES.UNLOCKED);
  assert.equal(parseLockState({ status1: 'device_status.error' }), LOCK_STATES.UNKNOWN);
  assert.equal(parseLockState({ minigw_lock_status: 'zz', status1: '' }), LOCK_STATES.UNKNOWN);
});

test('the platform id is the radio address, made safe for an external id', () => {
  assert.equal(platformIdOf({ address: 'RF:00A1B2' }), 'rf-00a1b2');
  assert.equal(platformIdOf({ device_id: '1234' }), '1234');
  assert.equal(platformIdOf({ area: '1', no: '7' }), '1-7');
  assert.equal(platformIdOf({}), null);
});

test('only door contacts, locks and temperature sensors are published', () => {
  const devices = parseDevices(sampleDevices());
  assert.deepEqual(
    devices.map((device) => device.kind),
    [DEVICE_KINDS.DOOR_CONTACT, DEVICE_KINDS.DOOR_CONTACT, DEVICE_KINDS.LOCK],
  );
  assert.equal(
    parseDevice({ type: 'device_type.temperature_sensor', address: 'RF:1', status_temp: '21.5' })
      .temperature,
    21.5,
  );
  assert.equal(parseDevice({ type: 'device_type.temperature_sensor', address: 'RF:1' }), null);
});

test('two devices with the same id: the first one is kept', () => {
  const [first] = sampleDevices();
  assert.equal(parseDevices([first, { ...first, name: 'Copy' }]).length, 1);
  assert.deepEqual(parseDevices(undefined), []);
});

test('a device without a name gets one', () => {
  assert.equal(
    parseDevice({ type: 'device_type.door_contact', address: 'RF:9', name: ' ' }).name,
    'Yale rf-9',
  );
});

test('the mode of the configured area, else the first one', () => {
  const entries = [
    { area: '1', mode: 'disarm' },
    { area: '2', mode: 'ARM' },
  ];
  assert.equal(parseMode(entries, 2), 'arm');
  assert.equal(parseMode(entries, 5), 'disarm');
  assert.equal(parseMode([{ area: '1', mode: 'weird' }], 1), null);
  assert.equal(parseMode(null, 1), null);
});

test('hub faults: anything but main.normal is a fault', () => {
  assert.deepEqual(
    parseFaults({
      acfail: 'main.normal',
      battery: 'main.lowbattery',
      tamper: 'main.normal',
      jam: '',
    }),
    { power: false, battery: true, tamper: false, jam: false },
  );
  assert.equal(parseFaults(null), null);
});
