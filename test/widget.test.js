import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { ALARM_WIDGET, WIDGET_ACTIONS, buildWidgetContent } from '../src/capabilities/widget.js';
import { parseDevices } from '../src/yale/parse.js';
import { YaleNetworkError } from '../src/yale/client.js';
import { startIntegration } from './helpers/harness.js';
import { sampleDevices } from './helpers/fakeYale.js';

function fakeHub(overrides = {}) {
  return {
    snapshot: {
      mode: 'arm',
      faults: { power: true, battery: true, tamper: false, jam: false },
      devices: parseDevices(sampleDevices()),
    },
    lastError: null,
    ...overrides,
  };
}

test('the content is rendered exactly as sent, in every state', () => {
  const hubs = [
    fakeHub(),
    fakeHub({ snapshot: null }),
    fakeHub({ lastError: new YaleNetworkError('down') }),
    fakeHub({ snapshot: { mode: null, faults: null, devices: [] } }),
  ];
  for (const hub of hubs) {
    for (const settings of [{}, { show_controls: true }]) {
      // [] = nothing the core would drop, truncate or trim
      assert.deepEqual(validateWidgetContent(buildWidgetContent(hub, settings)), []);
    }
  }
});

test('many doors with long names still fit the status list', () => {
  const devices = Array.from({ length: 20 }, (_, index) => ({
    type: 'device_type.door_contact',
    address: `RF:${index}`,
    name: `A very long door name that goes on and on ${index}`,
    status1: 'device_status.dc_open',
  }));
  const content = buildWidgetContent(
    fakeHub({ snapshot: { mode: 'home', faults: null, devices: parseDevices(devices) } }),
  );
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].items.length, 10);
});

test('the buttons only show when the dashboard owner turns them on', () => {
  const buttons = (settings) =>
    buildWidgetContent(fakeHub(), settings).components.filter((c) => c.type === 'button');
  assert.equal(buttons({}).length, 0);
  assert.equal(buttons({ show_controls: false }).length, 0);
  const shown = buttons({ show_controls: true });
  assert.deepEqual(
    shown.map((button) => button.action.key).sort(),
    Object.values(WIDGET_ACTIONS).sort(),
  );
  assert.ok(shown.every((button) => button.action.confirm === true));
});

test('a button arms the alarm, only with the controls turned on', async () => {
  const { gladys, cloud, timers } = await startIntegration();
  await timers.runAll();
  const refused = await gladys.fake.widgetAction(
    ALARM_WIDGET,
    WIDGET_ACTIONS.ARM_HOME,
    {},
    {
      settings: {},
    },
  );
  assert.equal(refused.success, false);
  assert.equal(cloud.mode, 'disarm');

  const ack = await gladys.fake.widgetAction(
    ALARM_WIDGET,
    WIDGET_ACTIONS.ARM_HOME,
    {},
    {
      settings: { show_controls: true },
    },
  );
  assert.equal(ack.success, true);
  assert.equal(cloud.mode, 'home');
});

test('the widget served through the SDK is valid', async () => {
  const { gladys, timers } = await startIntegration();
  await timers.runAll();
  const ack = await gladys.fake.widgetGet(ALARM_WIDGET, { settings: { show_controls: true } });
  assert.equal(ack.success, true);
});
