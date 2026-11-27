// -----------------------------------------------------------------------------
// The wiring between the SDK and the integration — no Yale logic here.
//
// Every handler is registered BEFORE connect(), as the SDK requires. index.js
// only creates the SDK client, calls this and connects; the tests call it with
// the fake Gladys of the SDK and a fake Yale cloud.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { testConnection } from './connection.js';
import { buildDiscoveredDevices, findDevice, isPanel } from './devices/index.js';
import { PANEL_FEATURES, panelIds } from './devices/panel.js';
import { LOCK_FEATURES } from './devices/lock.js';
import { SCENE_ACTION_HANDLERS } from './capabilities/scenes.js';
import { ALARM_WIDGET, alarmWidget } from './capabilities/widget.js';
import { createSync } from './sync.js';
import { YALE_MODES } from './yale/client.js';
import { createHub } from './yale/hub.js';
import { DEVICE_KINDS } from './yale/parse.js';

const logger = createLogger({ name: 'integration' });

/**
 * Register every handler on `gladys`.
 *
 * @param {object} gladys a GladysIntegration (or the SDK's fake one)
 * @param {object} [options]
 * @param {object} [options.hubOptions] passed to createHub (tests: fake client, timers)
 * @returns {{ hub: object, sync: object, getConfig: () => object }}
 */
export function wireIntegration(gladys, { hubOptions = {} } = {}) {
  let config = normalizeConfig();
  const getConfig = () => config;
  const sync = createSync({ gladys, getConfig });
  const hub = createHub({ ...hubOptions, onUpdate: sync.onUpdate, onError: sync.onError });

  // --- Discovery: read the hub now, then list what it has ----------------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> reading the Yale hub');
    await hub.refresh().catch(() => {});
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, hub.snapshot, config));
  });

  // --- Commands from the user ---------------------------------------------------
  // Throwing acks the command as failed: Gladys shows it on the device.
  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id}`);
    if (isPanel(gladys, config, device.external_id)) {
      if (feature.external_id !== panelIds(gladys, config.area_id).feature(PANEL_FEATURES.MODE)) {
        throw new Error(`${feature.external_id} is read-only`);
      }
      const mode = String(value);
      if (!Object.values(YALE_MODES).includes(mode)) {
        throw new Error(`Unknown alarm mode "${mode}"`);
      }
      await hub.setMode(mode);
      return;
    }
    const target = findDevice(gladys, hub.snapshot, device.external_id);
    if (
      target?.kind !== DEVICE_KINDS.LOCK ||
      !feature.external_id.endsWith(`:${LOCK_FEATURES.LOCK}`)
    ) {
      throw new Error(`${feature.external_id} cannot be controlled`);
    }
    if (Number(value) === 1) {
      await hub.lock(target);
    } else {
      await hub.unlock(target);
    }
  });

  // --- Configuration screen button ---------------------------------------------
  gladys.onAction('test_connection', () => testConnection(hub, config));

  // --- Scene actions (Gladys 5.1+) ----------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTION_HANDLERS)) {
    gladys.onSceneAction(key, (fields) => handler(gladys, { fields, hub }));
  }

  // --- Dashboard widget (Gladys 5.1+) --------------------------------------------
  gladys.onWidgetGet(ALARM_WIDGET, (request) => alarmWidget.get(hub, request));
  gladys.onWidgetAction(ALARM_WIDGET, (actionKey, _params, { settings } = {}) =>
    alarmWidget.action(hub, { actionKey, settings }),
  );

  // --- Configuration updated by the user -----------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    config = normalizeConfig(newConfig);
    hub.configure(config);
    await hub.refresh().catch(() => {});
  });

  // --- Connection lifecycle --------------------------------------------------------
  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      hub.configure(config);
      // Gladys may have restarted: publish everything again.
      sync.reset();
      hub.start();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: 'L’initialisation a échoué, consultez les journaux de l’intégration.',
          de: 'Die Initialisierung ist fehlgeschlagen, prüfe die Protokolle der Integration.',
          es: 'La inicialización ha fallado, consulte los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  gladys.on('disconnected', () => hub.stop());

  return { hub, sync, getConfig };
}
