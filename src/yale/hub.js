// -----------------------------------------------------------------------------
// The Yale hub as the integration sees it: the last snapshot read from the
// cloud, the refresh loop that keeps it current, and the orders sent to it.
//
// One loop for the whole hub, not one Gladys poll per device: a single round
// of three requests reads every device at once, and the cloud is not asked
// the same thing once per device.
//
// The hub does not talk to Gladys: it hands every new snapshot to `onUpdate`
// and every failure to `onError` (index.js publishes them, see src/sync.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials } from '../config.js';
import { YaleAuthError, createYaleClient } from './client.js';
import { LOCK_STATES, parseDevices, parseFaults, parseMode } from './parse.js';

/** Where a new snapshot comes from: an order of Gladys, or a read of the cloud. */
export const UPDATE_ORIGINS = { GLADYS: 'gladys', YALE: 'yale' };

const logger = createLogger({ name: 'yale-hub' });

// After a refused login, wait at least this long before trying again: the
// cloud locks an account that keeps sending a wrong password.
export const AUTH_RETRY_MS = 5 * 60 * 1000;

// After an order, read the hub again this soon to confirm what it did. The
// cloud takes a few seconds to report a new mode: read too early, it would
// still show the old one.
export const CONFIRM_DELAY_MS = 10_000;

/** Why there is no snapshot yet, for the messages shown to the user. */
export class NotConfiguredError extends Error {
  constructor() {
    super('The Yale e-mail and password are not filled in');
    this.name = 'NotConfiguredError';
  }
}

/**
 * @param {object} options
 * @param {(snapshot: object, previous: object|null, origin: string) => Promise<void>} options.onUpdate
 * @param {(error: Error, snapshot: object|null) => Promise<void>} options.onError
 * @param {typeof createYaleClient} [options.createClient] injected in the tests
 * @param {typeof setTimeout} [options.setTimer] injected in the tests
 * @param {typeof clearTimeout} [options.clearTimer] injected in the tests
 * @param {() => number} [options.now] injected in the tests
 */
export function createHub({
  onUpdate = async () => {},
  onError = async () => {},
  createClient = createYaleClient,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  now = Date.now,
} = {}) {
  let config = null;
  let client = null;
  let snapshot = null;
  let lastError = null;
  let lastSuccessAt = null;
  let timer = null;
  let running = false;
  // Refreshes never overlap: a second request waits for the running one.
  let inFlight = null;

  function schedule(delayMs) {
    if (!running) {
      return;
    }
    if (timer) {
      clearTimer(timer);
    }
    // The promise is returned for the tests' timers; setTimeout ignores it.
    timer = setTimer(() => {
      timer = null;
      return refresh().catch(() => {});
    }, delayMs);
    timer?.unref?.();
  }

  function nextDelay() {
    const interval = config.refresh_interval * 1000;
    return lastError instanceof YaleAuthError ? Math.max(interval, AUTH_RETRY_MS) : interval;
  }

  async function readSnapshot() {
    const [rawDevices, rawModes] = await Promise.all([client.getDevices(), client.getModes()]);
    // The health of the hub is a bonus: a hub that does not answer it still
    // has a mode and devices worth publishing.
    let rawStatus = null;
    try {
      rawStatus = await client.getPanelStatus();
    } catch (err) {
      logger.debug(`Panel status unavailable: ${err.message}`);
    }
    return {
      mode: parseMode(rawModes, config.area_id),
      faults: parseFaults(rawStatus),
      devices: parseDevices(rawDevices),
      read_at: new Date(now()).toISOString(),
    };
  }

  async function doRefresh() {
    const previous = snapshot;
    try {
      if (!config || !hasCredentials(config)) {
        throw new NotConfiguredError();
      }
      snapshot = await readSnapshot();
    } catch (err) {
      lastError = err;
      await onError(err, snapshot).catch((e) => logger.error('onError failed', e));
      throw err;
    }
    lastError = null;
    lastSuccessAt = now();
    await onUpdate(snapshot, previous, UPDATE_ORIGINS.YALE).catch((e) =>
      logger.error('onUpdate failed', e),
    );
    return snapshot;
  }

  /** Read the hub now. Resolves the new snapshot, rejects with the failure. */
  async function refresh() {
    if (!inFlight) {
      inFlight = doRefresh().finally(() => {
        inFlight = null;
        if (config) {
          schedule(nextDelay());
        }
      });
    }
    return inFlight;
  }

  /** A copy of the snapshot with one change, published at once after an order. */
  async function applyLocally(change) {
    if (!snapshot) {
      return;
    }
    const previous = snapshot;
    snapshot = change(structuredClone(snapshot));
    await onUpdate(snapshot, previous, UPDATE_ORIGINS.GLADYS).catch((e) =>
      logger.error('onUpdate failed', e),
    );
  }

  function requireClient() {
    if (!client || !config || !hasCredentials(config)) {
      throw new NotConfiguredError();
    }
    return client;
  }

  return {
    /** Apply a (new) configuration: a changed account starts a new session. */
    configure(newConfig) {
      const accountChanged =
        !config || newConfig.username !== config.username || newConfig.password !== config.password;
      const areaChanged = config && newConfig.area_id !== config.area_id;
      config = newConfig;
      if (accountChanged) {
        client = hasCredentials(config)
          ? createClient({ username: config.username, password: config.password })
          : null;
      }
      if (accountChanged || areaChanged) {
        snapshot = null;
        lastError = null;
      }
    },

    /** Start the loop: a first read now, then one per refresh interval. */
    start() {
      running = true;
      schedule(0);
    },

    stop() {
      running = false;
      if (timer) {
        clearTimer(timer);
        timer = null;
      }
    },

    refresh,

    get snapshot() {
      return snapshot;
    },

    get lastError() {
      return lastError;
    },

    get lastSuccessAt() {
      return lastSuccessAt;
    },

    /** Log in from scratch: what "Test the connection" checks first. */
    async login() {
      await requireClient().login();
    },

    async setMode(mode) {
      await requireClient().setMode(config.area_id, mode);
      logger.info(`Alarm mode set to ${mode}`);
      await applyLocally((next) => ({ ...next, mode }));
      schedule(CONFIRM_DELAY_MS);
    },

    async lock(device) {
      await requireClient().lock(device);
      logger.info(`Locked ${device.name}`);
      await applyLocally((next) => setLockState(next, device.id, LOCK_STATES.LOCKED));
      schedule(CONFIRM_DELAY_MS);
    },

    async unlock(device) {
      if (!config.lock_pin_code) {
        throw new MissingPinError();
      }
      await requireClient().unlock(device, config.lock_pin_code);
      logger.info(`Unlocked ${device.name}`);
      await applyLocally((next) => setLockState(next, device.id, LOCK_STATES.UNLOCKED));
      schedule(CONFIRM_DELAY_MS);
    },
  };
}

/** Unlocking was asked but no PIN code is configured. */
export class MissingPinError extends Error {
  constructor() {
    super('Unlocking needs the PIN code of the lock in the configuration');
    this.name = 'MissingPinError';
  }
}

function setLockState(snapshot, deviceId, state) {
  return {
    ...snapshot,
    devices: snapshot.devices.map((device) =>
      device.id === deviceId ? { ...device, state } : device,
    ),
  };
}
