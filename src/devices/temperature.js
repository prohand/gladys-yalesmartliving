// -----------------------------------------------------------------------------
// Device type: TEMPERATURE SENSOR (the hub accessories that report one).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { DEVICE_KINDS } from '../yale/parse.js';

export const TEMPERATURE_TYPE = 'temperature';

export const TEMPERATURE_FEATURES = { TEMPERATURE: 'temperature' };

export const temperature = {
  kind: DEVICE_KINDS.TEMPERATURE,
  type: TEMPERATURE_TYPE,

  buildDevice(gladys, device) {
    const ids = gladys.externalIds(TEMPERATURE_TYPE, device.id);
    return {
      name: device.name,
      external_id: ids.device,
      features: [
        {
          name: 'Temperature',
          external_id: ids.feature(TEMPERATURE_FEATURES.TEMPERATURE),
          category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          unit: DEVICE_FEATURE_UNITS.CELSIUS,
          min: -40,
          max: 80,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    };
  },

  states(gladys, device) {
    if (device.temperature === null) {
      return [];
    }
    const ids = gladys.externalIds(TEMPERATURE_TYPE, device.id);
    return [
      {
        device_feature_external_id: ids.feature(TEMPERATURE_FEATURES.TEMPERATURE),
        state: device.temperature,
      },
    ];
  },
};
