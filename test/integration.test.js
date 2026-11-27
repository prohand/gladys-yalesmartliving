import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIRM_DELAY_MS, AUTH_RETRY_MS } from '../src/yale/hub.js';
import { panelIds } from '../src/devices/panel.js';
import { CONFIG, startIntegration } from './helpers/harness.js';

const PANEL = 'ext:test-integration:panel:area-1';
const LOCK = 'ext:test-integration:lock:rf-00c4d5';

/** The device and feature objects Gladys hands to onSetValue. */
function target(externalId, featureKey) {
  return [{ external_id: externalId }, { external_id: `${externalId}:${featureKey}` }];
}

test('on connection, the hub is read and everything is published', async () => {
  const { gladys, timers } = await startIntegration();
  assert.deepEqual(timers.delays, [0]);
  await timers.runAll();

  assert.equal(gladys.fake.discoveredDevices.length, 4);
  assert.equal(gladys.fake.lastState(panelIds(gladys, 1).feature('mode')), 'disarm');
  assert.equal(gladys.fake.lastState(`${LOCK}:lock`), 1);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.ok(gladys.fake.transports.every((entry) => entry.transport === 'cloud'));
  assert.ok(gladys.fake.widgetRefreshes.includes('yale_alarm'));
  // the next read is planned at the refresh interval
  assert.deepEqual(timers.delays, [60_000]);
});

test('a second read with nothing new sends nothing new', async () => {
  const { gladys, timers } = await startIntegration();
  await timers.runAll();
  const states = gladys.fake.states.length;
  const discoveries = gladys.fake.bodies('POST', '/discovered_device').length;
  await timers.runAll();
  assert.equal(gladys.fake.states.length, states);
  assert.equal(gladys.fake.bodies('POST', '/discovered_device').length, discoveries);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('a change seen in the cloud is published and fires its scene trigger', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  cloud.mode = 'arm';
  cloud.devices[0].status1 = 'device_status.dc_open';
  await timers.runAll();
  assert.equal(gladys.fake.lastState(`${PANEL}:mode`), 'arm');
  assert.equal(gladys.fake.lastState('ext:test-integration:door:rf-00a1b2:opening'), 0);
  assert.deepEqual(gladys.fake.sceneEvents, [
    { key: 'alarm_mode_changed', data: { mode: 'arm', previous_mode: 'disarm', origin: 'yale' } },
    {
      key: 'door_state_changed',
      data: {
        device: 'ext:test-integration:door:rf-00a1b2',
        device_name: 'Front door',
        state: 'open',
      },
    },
  ]);
});

test('the user sets the alarm mode from Gladys', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  const ack = await gladys.fake.setValue(...target(PANEL, 'mode'), 'home');
  assert.equal(ack.success, true);
  assert.equal(cloud.mode, 'home');
  assert.equal(gladys.fake.lastState(`${PANEL}:mode`), 'home');
  assert.deepEqual(gladys.fake.sceneEvents.at(-1).data.origin, 'gladys');
  // a read confirms it soon
  assert.deepEqual(timers.delays, [CONFIRM_DELAY_MS]);
});

test('an unknown mode or a read-only feature is refused', async () => {
  const { gladys, timers } = await startIntegration();
  await timers.runAll();
  assert.equal((await gladys.fake.setValue(...target(PANEL, 'mode'), 'panic')).success, false);
  assert.equal((await gladys.fake.setValue(...target(PANEL, 'tamper'), 1)).success, false);
  assert.equal((await gladys.fake.setValue(...target(LOCK, 'door'), 1)).success, false);
});

test('the user unlocks then locks a door', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  assert.equal((await gladys.fake.setValue(...target(LOCK, 'lock'), 0)).success, true);
  assert.equal(gladys.fake.lastState(`${LOCK}:lock`), 0);
  assert.equal(cloud.devices[2].minigw_lock_status, '34');
  assert.equal((await gladys.fake.setValue(...target(LOCK, 'lock'), 1)).success, true);
  assert.equal(gladys.fake.lastState(`${LOCK}:lock`), 1);
});

test('without a PIN code, unlocking is refused and the cloud is not asked', async () => {
  const { gladys, cloud, timers } = await startIntegration({
    config: { ...CONFIG, lock_pin_code: '' },
  });
  await timers.runAll();
  const before = cloud.requests.length;
  const ack = await gladys.fake.setValue(...target(LOCK, 'lock'), 0);
  assert.equal(ack.success, false);
  assert.match(ack.error, /PIN/);
  assert.equal(cloud.requests.length, before);
});

test('a refused password is shown, and retried slowly', async () => {
  const { gladys, timers } = await startIntegration({
    config: { ...CONFIG, password: 'wrong' },
  });
  await timers.runAll();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /refused/);
  assert.deepEqual(timers.delays, [AUTH_RETRY_MS]);
});

test('an empty configuration asks for the account, without calling the cloud', async () => {
  const { gladys, cloud, timers } = await startIntegration({ config: {} });
  await timers.runAll();
  assert.equal(cloud.requests.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /e-mail et le mot de passe/);
});

test('a cloud outage turns the badge to unreachable, and back', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  cloud.offline = true;
  await timers.runAll();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.ok(gladys.fake.transports.slice(-4).every((entry) => entry.transport === 'unreachable'));
  cloud.offline = false;
  await timers.runAll();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.ok(gladys.fake.transports.slice(-4).every((entry) => entry.transport === 'cloud'));
});

test('the hub health is optional: a failing status endpoint still publishes the rest', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  cloud.statusBroken = true;
  await timers.runAll();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.lastState(`${PANEL}:mode`), 'disarm');
  assert.equal(gladys.fake.lastState(`${PANEL}:tamper`), undefined);
});

test('"Test the connection" says what it found', async () => {
  const { gladys } = await startIntegration({ config: { ...CONFIG, lock_pin_code: '' } });
  const ack = await gladys.fake.action('test_connection');
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /Connected/);
  assert.match(ack.data.message.en, /2 door contact\(s\), 1 lock\(s\)/);
  assert.match(ack.data.message.en, /No PIN code/);
  for (const language of ['fr', 'de', 'es']) {
    assert.ok(ack.data.message[language], language);
  }
});

test('"Test the connection" explains a refused password', async () => {
  const { gladys } = await startIntegration({ config: { ...CONFIG, password: 'nope' } });
  const ack = await gladys.fake.action('test_connection');
  assert.match(ack.data.message.en, /refused the e-mail or the password/);
});

test('a scan request reads the hub and lists its devices', async () => {
  const { gladys } = await startIntegration();
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 4);
});

test('a new configuration is applied at once', async () => {
  const { gladys, cloud, timers } = await startIntegration({ config: {} });
  await timers.runAll();
  await gladys.fake.configUpdated(CONFIG);
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.ok(cloud.requests.length > 0);
});

test('a disconnection stops the loop', async () => {
  const { gladys, timers } = await startIntegration();
  await timers.runAll();
  await gladys.disconnect();
  assert.deepEqual(timers.delays, []);
});
