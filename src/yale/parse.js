// -----------------------------------------------------------------------------
// From the raw answers of the Yale cloud to a plain model.
//
// The cloud describes every device of the hub in one list (device_status),
// typed by a `type` string and with its state spread over a few fields. This
// module is the only one that knows those field names: the rest of the code
// reads the model below, so a change of the API is fixed here alone.
//
//   snapshot = {
//     mode:    'disarm' | 'home' | 'arm' | null,
//     faults:  { power, battery, tamper, jam } | null,
//     devices: [{ id, kind, name, area, zone, sid, type, state, temperature }],
//   }
// -----------------------------------------------------------------------------

import { YALE_MODES } from './client.js';

/** The device kinds this integration publishes to Gladys. */
export const DEVICE_KINDS = {
  DOOR_CONTACT: 'door_contact',
  LOCK: 'lock',
  TEMPERATURE: 'temperature',
};

/** The `type` strings of the Yale cloud. */
export const YALE_DEVICE_TYPES = {
  DOOR_LOCK: 'device_type.door_lock',
  DOOR_CONTACT: 'device_type.door_contact',
};

export const DOOR_STATES = { OPEN: 'open', CLOSED: 'closed', UNKNOWN: 'unknown' };

export const LOCK_STATES = {
  LOCKED: 'locked',
  UNLOCKED: 'unlocked',
  DOOR_OPEN: 'door_open',
  UNKNOWN: 'unknown',
};

/** The hub faults, as the status endpoint names them. Healthy reads "main.normal". */
export const FAULTS = {
  power: 'acfail',
  battery: 'battery',
  tamper: 'tamper',
  jam: 'jam',
};
const HEALTHY = 'main.normal';

/**
 * The stable id of a device: its radio address (`address`, the "sid" the
 * lock commands use), else the cloud id, else its area and zone. It ends up in
 * the Gladys external_id, so it is lowercased and kept to [a-z0-9-].
 */
export function platformIdOf(raw) {
  const candidates = [
    raw?.address,
    raw?.device_id,
    raw?.area !== undefined && raw?.no !== undefined ? `${raw.area}-${raw.no}` : undefined,
  ];
  for (const candidate of candidates) {
    const id = String(candidate ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (id) {
      return id;
    }
  }
  return null;
}

/** Every status string a device carries (`status1` and the `status_open` list). */
function statusesOf(raw) {
  const list = [raw?.status1, ...(Array.isArray(raw?.status_open) ? raw.status_open : [])];
  return list.filter((status) => typeof status === 'string');
}

/** open / closed / unknown, for a door contact. */
export function parseDoorState(raw) {
  const statuses = statusesOf(raw);
  if (statuses.some((status) => status.includes('device_status.dc_open'))) {
    return DOOR_STATES.OPEN;
  }
  if (statuses.some((status) => status.includes('device_status.dc_close'))) {
    return DOOR_STATES.CLOSED;
  }
  return DOOR_STATES.UNKNOWN;
}

/**
 * locked / unlocked / door_open / unknown, for a door lock.
 *
 * A lock paired through the hub's module reports `minigw_lock_status`, a hex
 * bit field: bit 4 (16) the door is closed, bit 0 (1) the bolt is thrown. The
 * older ones only say it in `status1`.
 */
export function parseLockState(raw) {
  const bits = typeof raw?.minigw_lock_status === 'string' ? raw.minigw_lock_status.trim() : '';
  if (bits !== '' && /^[0-9a-f]+$/i.test(bits)) {
    const value = parseInt(bits, 16);
    const closed = (value & 16) === 16;
    const locked = (value & 1) === 1;
    if (!closed) {
      return LOCK_STATES.DOOR_OPEN;
    }
    return locked ? LOCK_STATES.LOCKED : LOCK_STATES.UNLOCKED;
  }
  const statuses = statusesOf(raw);
  if (statuses.some((status) => status.includes('device_status.unlock'))) {
    return LOCK_STATES.UNLOCKED;
  }
  if (statuses.some((status) => status.includes('device_status.lock'))) {
    return LOCK_STATES.LOCKED;
  }
  return LOCK_STATES.UNKNOWN;
}

/** A temperature in °C, or null: some sensors send it as a string. */
function parseTemperature(raw) {
  const value = raw?.status_temp;
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) && number > -60 && number < 100 ? number : null;
}

function kindOf(raw) {
  const type = String(raw?.type ?? '');
  if (type === YALE_DEVICE_TYPES.DOOR_LOCK) {
    return DEVICE_KINDS.LOCK;
  }
  if (type === YALE_DEVICE_TYPES.DOOR_CONTACT) {
    return DEVICE_KINDS.DOOR_CONTACT;
  }
  if (type.includes('temperature') && parseTemperature(raw) !== null) {
    return DEVICE_KINDS.TEMPERATURE;
  }
  // PIR, keypads, sirens, remotes...: the cloud reports no usable state for
  // them while the alarm is disarmed, so they are not published.
  return null;
}

/** One device of the model, or null for a device the integration does not publish. */
export function parseDevice(raw) {
  const kind = kindOf(raw);
  const id = platformIdOf(raw);
  if (!kind || !id) {
    return null;
  }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Yale ${id}`;
  const device = {
    id,
    kind,
    name,
    area: String(raw.area ?? ''),
    zone: String(raw.no ?? ''),
    sid: String(raw.address ?? ''),
    type: String(raw.type ?? ''),
    state: null,
    temperature: null,
  };
  if (kind === DEVICE_KINDS.LOCK) {
    device.state = parseLockState(raw);
  } else if (kind === DEVICE_KINDS.DOOR_CONTACT) {
    device.state = parseDoorState(raw);
  } else {
    device.temperature = parseTemperature(raw);
  }
  return device;
}

/** Every publishable device, the first one kept when two share an id. */
export function parseDevices(rawList) {
  const seen = new Set();
  const devices = [];
  for (const raw of Array.isArray(rawList) ? rawList : []) {
    const device = parseDevice(raw);
    if (device && !seen.has(device.id)) {
      seen.add(device.id);
      devices.push(device);
    }
  }
  return devices;
}

/** The mode of the configured area (the first entry when no area matches). */
export function parseMode(entries, areaId) {
  const list = Array.isArray(entries) ? entries : [];
  const entry = list.find((candidate) => String(candidate?.area) === String(areaId)) ?? list[0];
  const mode = typeof entry?.mode === 'string' ? entry.mode.toLowerCase() : null;
  return Object.values(YALE_MODES).includes(mode) ? mode : null;
}

/** The hub faults (true = a problem), or null when the status is unknown. */
export function parseFaults(status) {
  if (!status || typeof status !== 'object') {
    return null;
  }
  return Object.fromEntries(
    Object.entries(FAULTS).map(([fault, field]) => {
      const value = status[field];
      return [fault, typeof value === 'string' && value !== '' && value !== HEALTHY];
    }),
  );
}

/** Whether a lock state tells the door is open (null when it cannot tell). */
export function doorOpenFromLock(state) {
  if (state === LOCK_STATES.DOOR_OPEN) {
    return true;
  }
  if (state === LOCK_STATES.LOCKED || state === LOCK_STATES.UNLOCKED) {
    return false;
  }
  return null;
}
