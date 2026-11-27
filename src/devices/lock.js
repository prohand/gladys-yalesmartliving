// -----------------------------------------------------------------------------
// Device type: DOOR LOCK (Yale Doorman / Conexis / Linus paired to the hub).
//
// Two features: the bolt (1 locked, 0 unlocked), which the user can drive,
// and the door itself when the lock reports it (opening sensor, read-only).
// Locking needs nothing more; unlocking needs a PIN code of the lock, typed
// once in the configuration — without it, unlocking from Gladys is refused.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { DEVICE_KINDS, LOCK_STATES, doorOpenFromLock } from '../yale/parse.js';
import { openingValue } from './doorContact.js';

export const LOCK_TYPE = 'lock';

export const LOCK_FEATURES = { LOCK: 'lock', DOOR: 'door' };

export const lock = {
  kind: DEVICE_KINDS.LOCK,
  type: LOCK_TYPE,

  buildDevice(gladys, device) {
    const ids = gladys.externalIds(LOCK_TYPE, device.id);
    return {
      name: device.name,
      external_id: ids.device,
      features: [
        {
          name: 'Lock',
          external_id: ids.feature(LOCK_FEATURES.LOCK),
          category: DEVICE_FEATURE_CATEGORIES.LOCK,
          type: DEVICE_FEATURE_TYPES.LOCK.BINARY,
          min: 0,
          max: 1,
          read_only: false,
          has_feedback: true,
          keep_history: true,
        },
        {
          name: 'Door',
          external_id: ids.feature(LOCK_FEATURES.DOOR),
          category: DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
          min: 0,
          max: 1,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    };
  },

  states(gladys, device) {
    const ids = gladys.externalIds(LOCK_TYPE, device.id);
    const states = [];
    // A door left open says nothing about the bolt: only a closed door does.
    if (device.state === LOCK_STATES.LOCKED || device.state === LOCK_STATES.UNLOCKED) {
      states.push({
        device_feature_external_id: ids.feature(LOCK_FEATURES.LOCK),
        state: device.state === LOCK_STATES.LOCKED ? 1 : 0,
      });
    }
    const door = openingValue(doorOpenFromLock(device.state));
    if (door !== undefined) {
      states.push({ device_feature_external_id: ids.feature(LOCK_FEATURES.DOOR), state: door });
    }
    return states;
  },
};
