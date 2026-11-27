// -----------------------------------------------------------------------------
// Device type: DOOR CONTACT (door or window magnetic contact).
//
// Read-only, refreshed by the cloud loop. Gladys' opening sensor reads 1 for
// a closed contact and 0 for an open one.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { DEVICE_KINDS, DOOR_STATES } from '../yale/parse.js';

export const DOOR_CONTACT_TYPE = 'door';

export const DOOR_CONTACT_FEATURES = { OPENING: 'opening' };

/** Gladys value of an opening sensor: 1 closed, 0 open, undefined unknown. */
export function openingValue(open) {
  if (open === true) {
    return 0;
  }
  if (open === false) {
    return 1;
  }
  return undefined;
}

export const doorContact = {
  kind: DEVICE_KINDS.DOOR_CONTACT,
  type: DOOR_CONTACT_TYPE,

  buildDevice(gladys, device) {
    const ids = gladys.externalIds(DOOR_CONTACT_TYPE, device.id);
    return {
      name: device.name,
      external_id: ids.device,
      features: [
        {
          name: 'Opening',
          external_id: ids.feature(DOOR_CONTACT_FEATURES.OPENING),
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
    const ids = gladys.externalIds(DOOR_CONTACT_TYPE, device.id);
    const open =
      device.state === DOOR_STATES.OPEN ? true : device.state === DOOR_STATES.CLOSED ? false : null;
    const value = openingValue(open);
    return value === undefined
      ? []
      : [{ device_feature_external_id: ids.feature(DOOR_CONTACT_FEATURES.OPENING), state: value }];
  },
};
