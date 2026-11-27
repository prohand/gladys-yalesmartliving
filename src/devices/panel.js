// -----------------------------------------------------------------------------
// Device type: ALARM PANEL (the Yale hub, one per area).
//
// Gladys has no "alarm panel" category: the mode is a `text` / `select`
// feature whose choices are the three modes of the hub, so the dashboard shows
// a drop-down and a scene can set it. Its value is the mode as the API spells
// it (`disarm`, `home`, `arm`): stored by scenes, never translated.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { YALE_MODES } from '../yale/client.js';

export const PANEL_TYPE = 'panel';

export const PANEL_FEATURES = {
  MODE: 'mode',
  BATTERY_LOW: 'battery-low',
  TAMPER: 'tamper',
};

// The choices of the mode drop-down. Gladys shows the label as is.
export const MODE_OPTIONS = [
  { value: YALE_MODES.DISARM, label: 'Disarmed', sort_order: 0 },
  { value: YALE_MODES.HOME, label: 'Armed home (partial)', sort_order: 1 },
  { value: YALE_MODES.ARM, label: 'Armed away (full)', sort_order: 2 },
];

/** The ids of the panel of an area: the area is its only stable identity. */
export function panelIds(gladys, areaId) {
  return gladys.externalIds(PANEL_TYPE, `area-${areaId}`);
}

export const panel = {
  type: PANEL_TYPE,

  buildDevice(gladys, { areaId }) {
    const ids = panelIds(gladys, areaId);
    return {
      name: 'Yale alarm',
      external_id: ids.device,
      features: [
        {
          name: 'Alarm mode',
          external_id: ids.feature(PANEL_FEATURES.MODE),
          category: DEVICE_FEATURE_CATEGORIES.TEXT,
          type: DEVICE_FEATURE_TYPES.TEXT.SELECT,
          // Every feature carries name, min, max, read_only and has_feedback:
          // Gladys stores them NOT NULL. A text feature has no range: 0 / 0.
          min: 0,
          max: 0,
          read_only: false,
          // The mode shown is the one the cloud reports, re-read after a change.
          has_feedback: true,
          keep_history: false,
          supported_options: MODE_OPTIONS,
        },
        {
          name: 'Hub battery low',
          external_id: ids.feature(PANEL_FEATURES.BATTERY_LOW),
          category: DEVICE_FEATURE_CATEGORIES.BATTERY_LOW,
          type: DEVICE_FEATURE_TYPES.BATTERY_LOW.BINARY,
          min: 0,
          max: 1,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Tamper',
          external_id: ids.feature(PANEL_FEATURES.TAMPER),
          category: DEVICE_FEATURE_CATEGORIES.TAMPER,
          type: DEVICE_FEATURE_TYPES.TAMPER.BINARY,
          min: 0,
          max: 1,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    };
  },

  states(gladys, { areaId, mode, faults }) {
    const ids = panelIds(gladys, areaId);
    const states = [];
    if (mode) {
      states.push({ device_feature_external_id: ids.feature(PANEL_FEATURES.MODE), text: mode });
    }
    if (faults) {
      states.push(
        {
          device_feature_external_id: ids.feature(PANEL_FEATURES.BATTERY_LOW),
          state: faults.battery ? 1 : 0,
        },
        {
          device_feature_external_id: ids.feature(PANEL_FEATURES.TAMPER),
          state: faults.tamper ? 1 : 0,
        },
      );
    }
    return states;
  },
};
