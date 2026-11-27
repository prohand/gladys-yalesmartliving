// -----------------------------------------------------------------------------
// Dashboard widget "Yale alarm" (Gladys 5.1+).
//
// A status list (alarm mode, cloud connection, hub health, then the doors and
// locks) and, when the dashboard owner turns them on, three buttons to change
// the mode. The buttons are off by default: a dashboard can hang on a wall in
// the hallway, and disarming the alarm from it must be a deliberate choice.
// Every button asks for a confirmation before it acts.
//
// The content is declarative (no HTML), rendered by the core with its own
// theme. Its `params` are declared here and come back as sent: the handler
// never receives user input.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, createLogger } from '@gladysassistant/integration-sdk';
import { YALE_MODES } from '../yale/client.js';
import { DEVICE_KINDS, LOCK_STATES } from '../yale/parse.js';
import {
  DOOR_LABELS,
  FAULT_LABELS,
  LOCK_LABELS,
  MODE_LABELS,
  UNKNOWN_LABEL,
  errorMessage,
} from '../messages.js';

const logger = createLogger({ name: 'widget' });

// Widget key, as declared in the manifest `widgets` field. Forever.
export const ALARM_WIDGET = 'yale_alarm';

// Keys of the `button` actions the content declares.
export const WIDGET_ACTIONS = {
  ARM_AWAY: 'arm_away',
  ARM_HOME: 'arm_home',
  DISARM: 'disarm',
};

const ACTION_MODES = {
  [WIDGET_ACTIONS.ARM_AWAY]: YALE_MODES.ARM,
  [WIDGET_ACTIONS.ARM_HOME]: YALE_MODES.HOME,
  [WIDGET_ACTIONS.DISARM]: YALE_MODES.DISARM,
};

const MODE_COLORS = {
  [YALE_MODES.DISARM]: WIDGET_COLORS.SUCCESS,
  [YALE_MODES.HOME]: WIDGET_COLORS.WARNING,
  [YALE_MODES.ARM]: WIDGET_COLORS.DANGER,
};

// The core keeps 10 status rows: 3 for the hub, the rest for the doors.
const MAX_STATUS_ROWS = 10;
const STATUS_TEXT_MAX = 40;

/** A text cut to what a status row shows. */
function fit(text) {
  return text.length > STATUS_TEXT_MAX ? `${text.slice(0, STATUS_TEXT_MAX - 1)}…` : text;
}

function deviceRow(device) {
  if (device.kind === DEVICE_KINDS.LOCK) {
    return {
      label: fit(device.name),
      icon: 'lock',
      value: LOCK_LABELS[device.state] ?? UNKNOWN_LABEL,
      color:
        device.state === LOCK_STATES.LOCKED
          ? WIDGET_COLORS.SUCCESS
          : device.state === LOCK_STATES.UNKNOWN
            ? WIDGET_COLORS.NEUTRAL
            : WIDGET_COLORS.WARNING,
    };
  }
  return {
    label: fit(device.name),
    icon: 'log-in',
    value: DOOR_LABELS[device.state] ?? UNKNOWN_LABEL,
    color:
      device.state === 'open'
        ? WIDGET_COLORS.WARNING
        : device.state === 'closed'
          ? WIDGET_COLORS.SUCCESS
          : WIDGET_COLORS.NEUTRAL,
  };
}

function healthRow(snapshot) {
  const label = { en: 'Hub', fr: 'Centrale', de: 'Zentrale', es: 'Central' };
  if (!snapshot?.faults) {
    return { label, icon: 'activity', value: UNKNOWN_LABEL, color: WIDGET_COLORS.NEUTRAL };
  }
  const active = Object.entries(snapshot.faults)
    .filter(([, on]) => on)
    .map(([fault]) => FAULT_LABELS[fault]);
  if (active.length === 0) {
    return {
      label,
      icon: 'activity',
      value: { en: 'OK', fr: 'OK', de: 'OK', es: 'OK' },
      color: WIDGET_COLORS.SUCCESS,
    };
  }
  // The first fault, and how many more: a status value holds 40 characters.
  const more = active.length > 1 ? ` (+${active.length - 1})` : '';
  return {
    label,
    icon: 'alert-triangle',
    value: Object.fromEntries(
      Object.entries(active[0]).map(([language, text]) => [language, fit(`${text}${more}`)]),
    ),
    color: WIDGET_COLORS.DANGER,
  };
}

function connectionRow(hub) {
  const label = { en: 'Yale cloud', fr: 'Cloud Yale', de: 'Yale-Cloud', es: 'Nube Yale' };
  if (hub.lastError) {
    return {
      label,
      icon: 'cloud-off',
      value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
      color: WIDGET_COLORS.DANGER,
    };
  }
  if (!hub.snapshot) {
    return { label, icon: 'cloud', value: UNKNOWN_LABEL, color: WIDGET_COLORS.NEUTRAL };
  }
  return {
    label,
    icon: 'cloud',
    value: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
    color: WIDGET_COLORS.SUCCESS,
  };
}

function modeButtons() {
  return [
    {
      type: 'button',
      label: { en: 'Arm away', fr: 'Armer (total)', de: 'Extern scharf', es: 'Armar (total)' },
      icon: 'shield',
      style: 'danger',
      action: { key: WIDGET_ACTIONS.ARM_AWAY, confirm: true },
    },
    {
      type: 'button',
      label: {
        en: 'Arm home',
        fr: 'Armer (partiel)',
        de: 'Intern scharf',
        es: 'Armar (parcial)',
      },
      icon: 'home',
      style: 'secondary',
      action: { key: WIDGET_ACTIONS.ARM_HOME, confirm: true },
    },
    {
      type: 'button',
      label: { en: 'Disarm', fr: 'Désarmer', de: 'Unscharf', es: 'Desarmar' },
      icon: 'shield-off',
      style: 'primary',
      action: { key: WIDGET_ACTIONS.DISARM, confirm: true },
    },
  ];
}

/** The widget content, from what the hub knows now. */
export function buildWidgetContent(hub, settings = {}) {
  const snapshot = hub.snapshot;
  const mode = snapshot?.mode;
  const rows = [
    {
      label: { en: 'Alarm', fr: 'Alarme', de: 'Alarm', es: 'Alarma' },
      icon: 'shield',
      value: MODE_LABELS[mode] ?? UNKNOWN_LABEL,
      color: MODE_COLORS[mode] ?? WIDGET_COLORS.NEUTRAL,
    },
    connectionRow(hub),
    healthRow(snapshot),
  ];
  const doors = (snapshot?.devices ?? []).filter(
    (device) => device.kind !== DEVICE_KINDS.TEMPERATURE,
  );
  rows.push(...doors.slice(0, MAX_STATUS_ROWS - rows.length).map(deviceRow));

  const components = [{ type: 'status', items: rows }];
  if (settings.show_controls === true) {
    components.push(...modeButtons());
  }
  // The integration nudges the widget at every change (see src/sync.js): the
  // TTL only bounds how stale a missed nudge can leave it.
  return { ttl_seconds: 120, components };
}

/**
 * The handlers index.js registers: `get` with onWidgetGet, `action` with
 * onWidgetAction.
 */
export const alarmWidget = {
  async get(hub, { settings }) {
    logger.debug(`onWidgetGet <- ${ALARM_WIDGET}`);
    return buildWidgetContent(hub, settings ?? {});
  },

  // Resolves the toast shown to the user (≤ 200 characters). Throwing acks
  // the action as failed, with the message.
  async action(hub, { actionKey, settings }) {
    logger.info(`onWidgetAction <- ${ALARM_WIDGET}.${actionKey}`);
    const mode = ACTION_MODES[actionKey];
    if (!mode) {
      throw new Error(`Unknown widget action: ${actionKey}`);
    }
    // A content cached before the owner turned the buttons off can still
    // carry them: the setting decides, not the button.
    if (settings?.show_controls !== true) {
      throw new Error('The alarm controls are turned off for this widget');
    }
    try {
      await hub.setMode(mode);
    } catch (err) {
      logger.error(`Widget action ${actionKey} failed: ${err.message}`);
      // The ack carries one message: the English one, Gladys' fallback.
      throw new Error(errorMessage(err).en, { cause: err });
    }
    return MODE_LABELS[mode];
  },
};

/** Ask the core to re-pull the widget now (fire-and-forget, rate-limited core-side). */
export function refreshWidget(gladys) {
  gladys.requestWidgetRefresh(ALARM_WIDGET);
}
