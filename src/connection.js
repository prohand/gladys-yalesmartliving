// -----------------------------------------------------------------------------
// "Test the connection" (manifest action `test_connection`).
//
// Logs in from scratch, reads the hub once and says what it found, in the
// user's words: the mode, how many devices of each kind, and what is missing
// (a PIN code when there are locks).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { localize, pick } from './i18n.js';
import { MODE_LABELS, UNKNOWN_LABEL, errorMessage } from './messages.js';
import { DEVICE_KINDS } from './yale/parse.js';

const logger = createLogger({ name: 'connection' });

function count(snapshot, kind) {
  return snapshot.devices.filter((device) => device.kind === kind).length;
}

/** The answer shown under the button, `{ en, fr, de, es }`. */
export function describeSnapshot(snapshot, config) {
  const doors = count(snapshot, DEVICE_KINDS.DOOR_CONTACT);
  const locks = count(snapshot, DEVICE_KINDS.LOCK);
  const sensors = count(snapshot, DEVICE_KINDS.TEMPERATURE);
  const mode = MODE_LABELS[snapshot.mode] ?? UNKNOWN_LABEL;
  return localize((language) => {
    const parts = [
      pick(language, {
        en: `Connected to Yale Smart Living. Alarm: ${mode.en}.`,
        fr: `Connecté à Yale Smart Living. Alarme : ${mode.fr}.`,
        de: `Mit Yale Smart Living verbunden. Alarm: ${mode.de}.`,
        es: `Conectado a Yale Smart Living. Alarma: ${mode.es}.`,
      }),
      pick(language, {
        en: `Found ${doors} door contact(s), ${locks} lock(s) and ${sensors} temperature sensor(s): add them from the Discovery tab.`,
        fr: `Trouvé ${doors} contact(s) de porte, ${locks} serrure(s) et ${sensors} capteur(s) de température : ajoutez-les depuis l’onglet Découverte.`,
        de: `Gefunden: ${doors} Türkontakt(e), ${locks} Schloss/Schlösser und ${sensors} Temperatursensor(en): Füge sie im Tab Erkennung hinzu.`,
        es: `Encontrados ${doors} contacto(s) de puerta, ${locks} cerradura(s) y ${sensors} sensor(es) de temperatura: añádalos desde la pestaña Descubrimiento.`,
      }),
    ];
    if (locks > 0 && !config.lock_pin_code) {
      parts.push(
        pick(language, {
          en: 'No PIN code: the locks can be locked from Gladys, not unlocked.',
          fr: 'Pas de code PIN : les serrures peuvent être verrouillées depuis Gladys, pas déverrouillées.',
          de: 'Kein PIN-Code: Die Schlösser können von Gladys verriegelt, aber nicht entriegelt werden.',
          es: 'Sin código PIN: las cerraduras se pueden cerrar desde Gladys, pero no abrir.',
        }),
      );
    }
    if (!snapshot.mode) {
      parts.push(
        pick(language, {
          en: `No alarm mode for area ${config.area_id}: check the area number.`,
          fr: `Aucun mode d’alarme pour la zone ${config.area_id} : vérifiez le numéro de zone.`,
          de: `Kein Alarmmodus für Bereich ${config.area_id}: Prüfe die Bereichsnummer.`,
          es: `Ningún modo de alarma para la zona ${config.area_id}: compruebe el número de zona.`,
        }),
      );
    }
    return parts.join(' ');
  });
}

/** Handler of the `test_connection` action. */
export async function testConnection(hub, config) {
  try {
    await hub.login();
    const snapshot = await hub.refresh();
    return describeSnapshot(snapshot, config);
  } catch (err) {
    logger.warn(`Test the connection failed: ${err.message}`);
    return errorMessage(err);
  }
}
