// -----------------------------------------------------------------------------
// From the hub to Gladys.
//
// Every new snapshot (a cloud read, or the result of an order) goes through
// `onUpdate`: the device list when it changed, the states that changed, the
// scene events, the transport badge, the connection status and a nudge to the
// widget. Every failure goes through `onError`. Each step only sends what
// changed: the host API counts states per minute, and an unchanged device
// list re-published every minute would be noise.
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import { buildDiscoveredDevices, buildStates, buildTransportEntries } from './devices/index.js';
import { publishSceneEvents } from './capabilities/scenes.js';
import { refreshWidget } from './capabilities/widget.js';
import { errorMessage } from './messages.js';

const logger = createLogger({ name: 'sync' });

// Re-send an unchanged state this often, so a stable door stays recently dated.
export const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

/**
 * @param {object} options
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} options.gladys
 * @param {() => object} options.getConfig the current normalized config
 */
export function createSync({ gladys, getConfig }) {
  let publishedDevicesKey = null;
  let publishedTransport = null;
  let publishedStatus = null;

  async function publishDevices(snapshot, config) {
    const devices = buildDiscoveredDevices(gladys, snapshot, config);
    const key = JSON.stringify(devices.map((device) => [device.external_id, device.name]));
    if (key !== publishedDevicesKey) {
      await gladys.publishDiscoveredDevices(devices);
      publishedDevicesKey = key;
      // New devices need their badge too.
      publishedTransport = null;
      logger.info(`Published ${devices.length} device(s) to the Discovery tab`);
    }
  }

  async function publishTransport(snapshot, config, transport) {
    if (transport === publishedTransport) {
      return;
    }
    const entries = buildTransportEntries(gladys, snapshot, config, transport);
    if (entries.length > 0) {
      await gladys.publishTransports(entries);
      publishedTransport = transport;
    }
  }

  async function publishStatus(connected, message) {
    const key = JSON.stringify([connected, message ?? null]);
    if (key === publishedStatus) {
      return;
    }
    await gladys.setConnectionStatus(connected, message);
    publishedStatus = key;
  }

  return {
    async onUpdate(snapshot, previous, origin) {
      const config = getConfig();
      await publishDevices(snapshot, config);
      await gladys.publishChangedStates(buildStates(gladys, snapshot, config), {
        heartbeat: STATE_HEARTBEAT_MS,
      });
      await publishSceneEvents(gladys, previous, snapshot, origin);
      await publishTransport(snapshot, config, DEVICE_TRANSPORTS.CLOUD);
      await publishStatus(true);
      refreshWidget(gladys);
    },

    async onError(err, snapshot) {
      logger.warn(`Yale cloud read failed: ${err.message}`);
      await publishStatus(false, errorMessage(err));
      if (snapshot) {
        await publishTransport(snapshot, getConfig(), DEVICE_TRANSPORTS.UNREACHABLE);
      }
      refreshWidget(gladys);
    },

    /** Forget what was sent: after a reconnection, Gladys may have lost it. */
    reset() {
      publishedDevicesKey = null;
      publishedTransport = null;
      publishedStatus = null;
      gladys.forgetPublishedStates();
    },
  };
}
