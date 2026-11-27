// -----------------------------------------------------------------------------
// Device registry.
//
// The devices come from the cloud: one panel per configured area, plus the
// door contacts, locks and temperature sensors the hub lists. Each type lives
// in its own file and exposes the same shape:
//   - kind                        : the model kind it serves (src/yale/parse.js)
//   - type                        : the first part of its external ids, forever
//   - buildDevice(gladys, device) : the discovery payload sent to Gladys
//   - states(gladys, device)      : the states of its features, from the model
// -----------------------------------------------------------------------------

import { panel, panelIds } from './panel.js';
import { doorContact } from './doorContact.js';
import { lock } from './lock.js';
import { temperature } from './temperature.js';

export const DEVICE_TYPES = [doorContact, lock, temperature];

function typeOfKind(kind) {
  return DEVICE_TYPES.find((type) => type.kind === kind);
}

/** The external id of a device of the model. */
export function deviceExternalId(gladys, device) {
  return gladys.externalIds(typeOfKind(device.kind).type, device.id).device;
}

/**
 * The discovery payload: the panel of the configured area, then every device
 * of the last snapshot. Nothing before a first snapshot: a panel published
 * without its hub would be a device that never answers.
 */
export function buildDiscoveredDevices(gladys, snapshot, config) {
  if (!snapshot) {
    return [];
  }
  return [
    panel.buildDevice(gladys, { areaId: config.area_id }),
    ...snapshot.devices.map((device) => typeOfKind(device.kind).buildDevice(gladys, device)),
  ];
}

/** Every state the snapshot tells, in the publishStates format. */
export function buildStates(gladys, snapshot, config) {
  if (!snapshot) {
    return [];
  }
  return [
    ...panel.states(gladys, {
      areaId: config.area_id,
      mode: snapshot.mode,
      faults: snapshot.faults,
    }),
    ...snapshot.devices.flatMap((device) => typeOfKind(device.kind).states(gladys, device)),
  ];
}

/** Whether an external id is the panel of the configured area. */
export function isPanel(gladys, config, externalId) {
  return panelIds(gladys, config.area_id).device === externalId;
}

/** The device of the snapshot behind an external id, or undefined. */
export function findDevice(gladys, snapshot, externalId) {
  return snapshot?.devices.find((device) => deviceExternalId(gladys, device) === externalId);
}

/** The cloud transport badge: one entry per published device. */
export function buildTransportEntries(gladys, snapshot, config, transport) {
  return buildDiscoveredDevices(gladys, snapshot, config).map((device) => ({
    external_id: device.external_id,
    transport,
  }));
}
