// -----------------------------------------------------------------------------
// The user-facing words of the integration, in every language of src/i18n.js.
// -----------------------------------------------------------------------------

import { YALE_MODES, YaleApiError, YaleAuthError, YaleNetworkError } from './yale/client.js';
import { MissingPinError, NotConfiguredError } from './yale/hub.js';
import { DOOR_STATES, LOCK_STATES } from './yale/parse.js';

export const MODE_LABELS = {
  [YALE_MODES.DISARM]: { en: 'Disarmed', fr: 'Désarmée', de: 'Unscharf', es: 'Desarmada' },
  [YALE_MODES.HOME]: {
    en: 'Armed home',
    fr: 'Armée partielle',
    de: 'Intern scharf',
    es: 'Armada parcial',
  },
  [YALE_MODES.ARM]: {
    en: 'Armed away',
    fr: 'Armée totale',
    de: 'Extern scharf',
    es: 'Armada total',
  },
};

export const UNKNOWN_LABEL = { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' };

export const DOOR_LABELS = {
  [DOOR_STATES.OPEN]: { en: 'Open', fr: 'Ouverte', de: 'Offen', es: 'Abierta' },
  [DOOR_STATES.CLOSED]: { en: 'Closed', fr: 'Fermée', de: 'Geschlossen', es: 'Cerrada' },
  [DOOR_STATES.UNKNOWN]: UNKNOWN_LABEL,
};

export const LOCK_LABELS = {
  [LOCK_STATES.LOCKED]: { en: 'Locked', fr: 'Verrouillée', de: 'Verriegelt', es: 'Cerrada' },
  [LOCK_STATES.UNLOCKED]: {
    en: 'Unlocked',
    fr: 'Déverrouillée',
    de: 'Entriegelt',
    es: 'Abierta (sin cerrojo)',
  },
  [LOCK_STATES.DOOR_OPEN]: {
    en: 'Door open',
    fr: 'Porte ouverte',
    de: 'Tür offen',
    es: 'Puerta abierta',
  },
  [LOCK_STATES.UNKNOWN]: UNKNOWN_LABEL,
};

export const FAULT_LABELS = {
  power: { en: 'Mains power lost', fr: 'Coupure secteur', de: 'Netzausfall', es: 'Corte de red' },
  battery: {
    en: 'Hub battery low',
    fr: 'Batterie centrale faible',
    de: 'Zentrale: Batterie schwach',
    es: 'Batería central baja',
  },
  tamper: { en: 'Tamper', fr: 'Autoprotection', de: 'Sabotage', es: 'Sabotaje' },
  jam: { en: 'Radio jamming', fr: 'Brouillage radio', de: 'Funkstörung', es: 'Interferencia' },
};

/** Why the hub cannot be read, in words the user can act on. */
export function errorMessage(err) {
  if (err instanceof NotConfiguredError) {
    return {
      en: 'Fill in the e-mail and password of your Yale Smart Living account.',
      fr: 'Renseignez l’e-mail et le mot de passe de votre compte Yale Smart Living.',
      de: 'Gib die E-Mail-Adresse und das Passwort deines Yale-Smart-Living-Kontos ein.',
      es: 'Indique el correo y la contraseña de su cuenta Yale Smart Living.',
    };
  }
  if (err instanceof YaleAuthError) {
    return {
      en: 'Yale refused the e-mail or the password. Check them in the Yale Smart Living app.',
      fr: 'Yale a refusé l’e-mail ou le mot de passe. Vérifiez-les dans l’application Yale Smart Living.',
      de: 'Yale hat die E-Mail-Adresse oder das Passwort abgelehnt. Prüfe sie in der Yale-Smart-Living-App.',
      es: 'Yale ha rechazado el correo o la contraseña. Compruébelos en la app Yale Smart Living.',
    };
  }
  if (err instanceof MissingPinError) {
    return {
      en: 'Unlocking needs the PIN code of the lock: fill it in the configuration.',
      fr: 'Déverrouiller demande le code PIN de la serrure : renseignez-le dans la configuration.',
      de: 'Zum Entriegeln wird der PIN-Code des Schlosses benötigt: Trage ihn in der Konfiguration ein.',
      es: 'Para abrir hace falta el código PIN de la cerradura: indíquelo en la configuración.',
    };
  }
  if (err instanceof YaleNetworkError) {
    return {
      en: 'The Yale cloud cannot be reached. Gladys will try again.',
      fr: 'Le cloud Yale est injoignable. Gladys va réessayer.',
      de: 'Die Yale-Cloud ist nicht erreichbar. Gladys versucht es erneut.',
      es: 'No se puede acceder a la nube de Yale. Gladys lo volverá a intentar.',
    };
  }
  if (err instanceof YaleApiError) {
    return {
      en: 'The Yale cloud answered with an error. Details are in the integration logs.',
      fr: 'Le cloud Yale a répondu par une erreur. Le détail est dans les journaux de l’intégration.',
      de: 'Die Yale-Cloud hat mit einem Fehler geantwortet. Details stehen in den Protokollen der Integration.',
      es: 'La nube de Yale ha respondido con un error. El detalle está en los registros de la integración.',
    };
  }
  return {
    en: 'Unexpected error, check the integration logs.',
    fr: 'Erreur inattendue, consultez les journaux de l’intégration.',
    de: 'Unerwarteter Fehler, prüfe die Protokolle der Integration.',
    es: 'Error inesperado, consulte los registros de la integración.',
  };
}
