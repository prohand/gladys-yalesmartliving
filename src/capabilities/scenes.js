// -----------------------------------------------------------------------------
// Scene triggers and scene actions (Gladys 5.1+).
//
// Triggers say "this happened": each one is fired once per TRANSITION seen
// between two snapshots of the hub, never on the first snapshot (nothing
// changed, Gladys just started). Every event says where the change came
// from (`origin`): `gladys` for an order Gladys gave, `yale` for anything else
// (the app, a keypad, a key fob, someone at the door). A scene that answers a
// change by giving an order filters on `yale`, so it can never loop on itself.
//
// Actions are operations a scene author places in a scene: they receive the
// RESOLVED fields and return the declared outputs. A refused order is an
// output (`done: false`), never a failure: a scene action is not a condition,
// the scene author gates on the output.
//
// Keys are stored in users' scenes: never rename one.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { deviceExternalId, findDevice } from '../devices/index.js';
import { YALE_MODES } from '../yale/client.js';
import { UPDATE_ORIGINS } from '../yale/hub.js';
import { DEVICE_KINDS, DOOR_STATES, LOCK_STATES, doorOpenFromLock } from '../yale/parse.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_TRIGGERS = {
  ALARM_MODE_CHANGED: 'alarm_mode_changed',
  DOOR_STATE_CHANGED: 'door_state_changed',
  LOCK_STATE_CHANGED: 'lock_state_changed',
  PANEL_FAULT: 'panel_fault',
};

export const SCENE_ACTIONS = {
  SET_ALARM_MODE: 'set_alarm_mode',
  LOCK_DOOR: 'lock_door',
  UNLOCK_DOOR: 'unlock_door',
  REFRESH_STATUS: 'refresh_status',
};

/** Where a change comes from: the values of the `origin` filter. */
export const ORIGINS = UPDATE_ORIGINS;

/** The door state of a device of the model, as open / closed / null. */
function doorOf(device) {
  if (device.kind === DEVICE_KINDS.DOOR_CONTACT) {
    return device.state === DOOR_STATES.UNKNOWN ? null : device.state;
  }
  if (device.kind === DEVICE_KINDS.LOCK) {
    const open = doorOpenFromLock(device.state);
    return open === null ? null : open ? DOOR_STATES.OPEN : DOOR_STATES.CLOSED;
  }
  return null;
}

/** The bolt of a lock, as locked / unlocked / null (a door left open hides it). */
function boltOf(device) {
  return device.state === LOCK_STATES.LOCKED || device.state === LOCK_STATES.UNLOCKED
    ? device.state
    : null;
}

/**
 * The scene events between two snapshots, in the order they are fired.
 * `data` holds only the keys the manifest declares (fields and variables).
 */
export function sceneEventsBetween(gladys, previous, current, origin = ORIGINS.YALE) {
  if (!previous || !current) {
    return [];
  }
  const events = [];

  if (previous.mode && current.mode && previous.mode !== current.mode) {
    events.push({
      key: SCENE_TRIGGERS.ALARM_MODE_CHANGED,
      data: { mode: current.mode, previous_mode: previous.mode, origin },
    });
  }

  const before = new Map(previous.devices.map((device) => [device.id, device]));
  for (const device of current.devices) {
    const old = before.get(device.id);
    if (!old) {
      continue;
    }
    const common = { device: deviceExternalId(gladys, device), device_name: device.name };

    const door = doorOf(device);
    const oldDoor = doorOf(old);
    if (door && oldDoor && door !== oldDoor) {
      events.push({ key: SCENE_TRIGGERS.DOOR_STATE_CHANGED, data: { ...common, state: door } });
    }

    if (device.kind === DEVICE_KINDS.LOCK) {
      // Only a closed door tells the bolt: a change is news when both
      // snapshots saw it.
      const bolt = boltOf(device);
      const oldBolt = boltOf(old);
      if (bolt && oldBolt && bolt !== oldBolt) {
        events.push({
          key: SCENE_TRIGGERS.LOCK_STATE_CHANGED,
          data: { ...common, state: bolt, origin },
        });
      }
    }
  }

  if (previous.faults && current.faults) {
    for (const [fault, active] of Object.entries(current.faults)) {
      if (active && !previous.faults[fault]) {
        events.push({ key: SCENE_TRIGGERS.PANEL_FAULT, data: { fault } });
      }
    }
  }
  return events;
}

/** Fire the events between two snapshots; a refused event never stops the others. */
export async function publishSceneEvents(gladys, previous, current, origin) {
  for (const { key, data } of sceneEventsBetween(gladys, previous, current, origin)) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.error(`Scene event ${key} refused`, err);
    }
  }
}

/** The lock of the snapshot behind a `"source": "devices"` field, or undefined. */
function lockOf(gladys, hub, externalId) {
  const device = findDevice(gladys, hub.snapshot, externalId);
  return device?.kind === DEVICE_KINDS.LOCK ? device : undefined;
}

/**
 * The handlers, keyed by the manifest key. index.js registers each one with
 * `gladys.onSceneAction(key, (fields) => handler(gladys, { fields, hub }))`.
 */
export const SCENE_ACTION_HANDLERS = {
  async [SCENE_ACTIONS.SET_ALARM_MODE](gladys, { fields, hub }) {
    const mode = String(fields.mode ?? '');
    if (!Object.values(YALE_MODES).includes(mode)) {
      return { done: false, mode: hub.snapshot?.mode ?? '' };
    }
    try {
      await hub.setMode(mode);
      return { done: true, mode };
    } catch (err) {
      logger.error(`Scene action ${SCENE_ACTIONS.SET_ALARM_MODE} failed: ${err.message}`);
      return { done: false, mode: hub.snapshot?.mode ?? '' };
    }
  },

  async [SCENE_ACTIONS.LOCK_DOOR](gladys, { fields, hub }) {
    const device = lockOf(gladys, hub, fields.device);
    if (!device) {
      return { done: false };
    }
    try {
      await hub.lock(device);
      return { done: true };
    } catch (err) {
      logger.error(`Scene action ${SCENE_ACTIONS.LOCK_DOOR} failed: ${err.message}`);
      return { done: false };
    }
  },

  async [SCENE_ACTIONS.UNLOCK_DOOR](gladys, { fields, hub }) {
    const device = lockOf(gladys, hub, fields.device);
    if (!device) {
      return { done: false };
    }
    try {
      await hub.unlock(device);
      return { done: true };
    } catch (err) {
      logger.error(`Scene action ${SCENE_ACTIONS.UNLOCK_DOOR} failed: ${err.message}`);
      return { done: false };
    }
  },

  async [SCENE_ACTIONS.REFRESH_STATUS](gladys, { hub }) {
    let snapshot = hub.snapshot;
    try {
      snapshot = await hub.refresh();
    } catch (err) {
      logger.error(`Scene action ${SCENE_ACTIONS.REFRESH_STATUS} failed: ${err.message}`);
    }
    const devices = snapshot?.devices ?? [];
    return {
      mode: snapshot?.mode ?? '',
      open_doors: devices.filter((device) => doorOf(device) === DOOR_STATES.OPEN).length,
      unlocked_locks: devices.filter((device) => boltOf(device) === LOCK_STATES.UNLOCKED).length,
    };
  },
};
