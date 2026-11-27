// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of
// `gladys-assistant-integration.json`. This module only provides the defaults
// and normalizes the received object, so the rest of the code never deals with
// `undefined` or with numbers typed as strings.
// -----------------------------------------------------------------------------

// Bounds of the refresh interval, in seconds. The Yale cloud is the same one
// the mobile app polls: going below 30 s gains nothing and risks a ban.
export const MIN_REFRESH_SECONDS = 30;
export const MAX_REFRESH_SECONDS = 3600;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  username: '',
  password: '',
  area_id: 1,
  lock_pin_code: '',
  refresh_interval: 60,
};

/** A whole number within [min, max], or the fallback when it is not a number. */
function boundedInteger(value, fallback, min, max) {
  const number = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw ?? {};
  return {
    ...DEFAULT_CONFIG,
    ...source,
    // The e-mail is compared as typed by the Yale app: only spaces are noise.
    username: String(source.username ?? '').trim(),
    password: String(source.password ?? ''),
    area_id: boundedInteger(source.area_id, DEFAULT_CONFIG.area_id, 1, 99),
    // A PIN code is digits only; spaces typed around it are dropped.
    lock_pin_code: String(source.lock_pin_code ?? '').replace(/\s+/g, ''),
    refresh_interval: boundedInteger(
      source.refresh_interval,
      DEFAULT_CONFIG.refresh_interval,
      MIN_REFRESH_SECONDS,
      MAX_REFRESH_SECONDS,
    ),
  };
}

/** Whether the account fields are filled in: nothing can work without them. */
export function hasCredentials(config) {
  return config.username !== '' && config.password !== '';
}
