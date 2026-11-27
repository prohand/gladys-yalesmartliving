// -----------------------------------------------------------------------------
// Yale Smart Living cloud client.
//
// The Yale Smart Living app (Sync / Smart Home Alarm hubs) talks to a single
// cloud API, the one the open-source clients of the community use as well
// (yale-smart-alarm-client, behind the Home Assistant integration):
//
//   POST /o/token/                  OAuth2 "password" / "refresh_token" grant
//   GET  /services/                 the API base URL the account must use
//   GET  /api/panel/device_status/  every device of the hub, with its state
//   GET  /api/panel/mode/           the alarm mode of each area
//   POST /api/panel/mode/           change it (area, mode)
//   GET  /api/panel/status/         the hub health (mains, battery, tamper, jam)
//   POST /api/panel/device_control/ lock a door lock
//   POST /api/minigw/unlock/        unlock it, with a PIN code
//
// Every answer that changes something carries `code: "000"` on success.
//
// There is no local API: the hub only speaks to the cloud, so this is the
// integration's only transport (manifest `transports: ["cloud"]`).
//
// Security: the password, the PIN code and the tokens never reach a log line
// or an error message. `fetchImpl` is injected so the tests never touch the
// network.
// -----------------------------------------------------------------------------

export const YALE_HOST = 'https://mob.yalehomesystem.co.uk/yapi';

// The public OAuth2 client credentials of the Yale mobile app (base64 of
// `client_id:client_secret`). They identify the app, not the user: every
// client of this API sends the same value, the user's own credentials go in
// the form body.
export const YALE_CLIENT_AUTH =
  'VnVWWDZYVjlXSUNzVHJhcUVpdVNCUHBwZ3ZPakxUeXNsRU1LUHBjdTpkd3RPbE15WEtENUJ5ZW1GWHV0am55eGhrc0U3V0ZFY2p0dFcyOXRaSWNuWHlSWHFsWVBEZ1BSZE1xczF4R3VwVTlxa1o4UE5ubGlQanY5Z2hBZFFtMHpsM0h4V3dlS0ZBcGZzakpMcW1GMm1HR1lXRlpad01MRkw3MGR0bmNndQ==';

export const ENDPOINTS = {
  TOKEN: '/o/token/',
  SERVICES: '/services/',
  DEVICES_STATUS: '/api/panel/device_status/',
  MODE: '/api/panel/mode/',
  PANEL_STATUS: '/api/panel/status/',
  DEVICE_CONTROL: '/api/panel/device_control/',
  UNLOCK: '/api/minigw/unlock/',
};

export const CODE_SUCCESS = '000';

// The alarm modes the API knows, as it spells them.
export const YALE_MODES = {
  DISARM: 'disarm',
  HOME: 'home',
  ARM: 'arm',
};

export const DEFAULT_TIMEOUT_MS = 15_000;

// Renew the access token a minute before the cloud says it expires, so a
// refresh never races its expiry.
const EXPIRY_MARGIN_MS = 60_000;

/** The account is refused: wrong e-mail or password, or a locked account. */
export class YaleAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'YaleAuthError';
  }
}

/** The cloud answered, but not with what was asked (HTTP error, refused order...). */
export class YaleApiError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.name = 'YaleApiError';
    this.status = status;
    this.code = code;
  }
}

/** The cloud could not be reached at all (DNS, timeout, connection refused...). */
export class YaleNetworkError extends Error {
  constructor(message) {
    super(message);
    this.name = 'YaleNetworkError';
  }
}

/**
 * The API base URL announced by `/services/`, when it is a usable one.
 * Only https is accepted: the bearer token travels with every request.
 */
export function parseServicesHost(body) {
  const url = typeof body?.yapi === 'string' ? body.yapi.trim() : '';
  if (!url) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return null;
    }
  } catch {
    return null;
  }
  return url.replace(/\/+$/, '');
}

/**
 * Create a client bound to one Yale account.
 *
 * @param {object} options
 * @param {string} options.username the e-mail of the Yale Smart Living account
 * @param {string} options.password its password
 * @param {typeof fetch} [options.fetchImpl] injected in the tests
 * @param {number} [options.timeoutMs] per request
 * @param {() => number} [options.now] clock, injected in the tests
 */
export function createYaleClient({
  username,
  password,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  now = Date.now,
}) {
  let host = YALE_HOST;
  let accessToken = null;
  let refreshToken = null;
  let expiresAt = 0;
  // One login at a time: the refresh loop and a user command may both find
  // the token expired, and a second password grant would revoke the first.
  let pendingLogin = null;

  async function send(url, init) {
    let response;
    try {
      response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      const reason = err?.name === 'TimeoutError' ? 'timeout' : (err?.message ?? 'unknown');
      throw new YaleNetworkError(`Yale cloud unreachable (${reason})`);
    }
    return response;
  }

  async function readJson(response) {
    const text = await response.text();
    if (!text) {
      return {};
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new YaleApiError(`Yale cloud answered something that is not JSON`, {
        status: response.status,
      });
    }
  }

  async function grant(payload) {
    const response = await send(`${host}${ENDPOINTS.TOKEN}`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${YALE_CLIENT_AUTH}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams(payload).toString(),
    });
    const body = await readJson(response).catch(() => ({}));
    // OAuth2 answers a refused password with 400 invalid_grant, older
    // gateways with 401/403: all three mean "the account is refused".
    if (
      response.status === 401 ||
      response.status === 403 ||
      (response.status === 400 && body?.error === 'invalid_grant')
    ) {
      throw new YaleAuthError('Yale refused the e-mail or the password');
    }
    if (!response.ok) {
      throw new YaleApiError(`Yale login failed (HTTP ${response.status})`, {
        status: response.status,
      });
    }
    if (typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string') {
      throw new YaleAuthError('Yale login answered without a token');
    }
    accessToken = body.access_token;
    refreshToken = body.refresh_token;
    const lifetime = Number(body.expires_in);
    expiresAt = Number.isFinite(lifetime) && lifetime > 0 ? now() + lifetime * 1000 : Infinity;
  }

  async function updateServices() {
    // Best effort: the default host serves every account known so far, a
    // failure here must not fail the login.
    try {
      const response = await send(`${host}${ENDPOINTS.SERVICES}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      if (!response.ok) {
        return;
      }
      const announced = parseServicesHost(await readJson(response));
      if (announced) {
        host = announced;
      }
    } catch {
      // keep the current host
    }
  }

  async function login({ forcePassword = false } = {}) {
    if (pendingLogin) {
      return pendingLogin;
    }
    pendingLogin = (async () => {
      if (refreshToken && !forcePassword) {
        try {
          await grant({ grant_type: 'refresh_token', refresh_token: refreshToken });
          return;
        } catch (err) {
          if (err instanceof YaleNetworkError) {
            throw err;
          }
          // An expired refresh token: start over with the password.
          refreshToken = null;
        }
      }
      if (!username || !password) {
        throw new YaleAuthError('The Yale e-mail and password are not filled in');
      }
      await grant({ grant_type: 'password', username, password });
      await updateServices();
    })();
    try {
      await pendingLogin;
    } finally {
      pendingLogin = null;
    }
  }

  async function ensureToken() {
    if (!accessToken || now() >= expiresAt - EXPIRY_MARGIN_MS) {
      await login();
    }
  }

  /**
   * One authenticated call. A 401/403 means the token is no longer valid:
   * log in again and retry once.
   */
  async function call(method, endpoint, params) {
    await ensureToken();
    for (let attempt = 0; ; attempt += 1) {
      const init = {
        method,
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      };
      if (params) {
        init.headers['Content-Type'] = 'application/x-www-form-urlencoded';
        init.body = new URLSearchParams(
          Object.entries(params).map(([key, value]) => [key, String(value)]),
        ).toString();
      }
      const response = await send(`${host}${endpoint}`, init);
      if ((response.status === 401 || response.status === 403) && attempt === 0) {
        accessToken = null;
        await login();
        continue;
      }
      if (!response.ok) {
        throw new YaleApiError(
          `Yale cloud refused ${method} ${endpoint} (HTTP ${response.status})`,
          {
            status: response.status,
          },
        );
      }
      return readJson(response);
    }
  }

  /** A command: the cloud must answer `code: "000"`. */
  async function command(endpoint, params) {
    const body = await call('POST', endpoint, params);
    if (body?.code !== CODE_SUCCESS) {
      const reason = typeof body?.message === 'string' ? `: ${body.message.slice(0, 120)}` : '';
      throw new YaleApiError(`Yale refused the order (code ${body?.code ?? 'none'})${reason}`, {
        code: body?.code,
      });
    }
    return body;
  }

  return {
    login: () => login({ forcePassword: true }),

    /** The API base URL in use (after `/services/`). */
    get host() {
      return host;
    },

    /** Every device of the hub, raw (`data` of device_status). */
    async getDevices() {
      const body = await call('GET', ENDPOINTS.DEVICES_STATUS);
      return Array.isArray(body?.data) ? body.data : [];
    },

    /** The mode entries of every area, raw (`data` of mode). */
    async getModes() {
      const body = await call('GET', ENDPOINTS.MODE);
      return Array.isArray(body?.data) ? body.data : [];
    },

    /** The hub health, raw (`data` of status). */
    async getPanelStatus() {
      const body = await call('GET', ENDPOINTS.PANEL_STATUS);
      return body?.data && typeof body.data === 'object' ? body.data : null;
    },

    /** Change the alarm mode of an area. */
    async setMode(area, mode) {
      if (!Object.values(YALE_MODES).includes(mode)) {
        throw new YaleApiError(`Unknown alarm mode "${mode}"`);
      }
      await command(ENDPOINTS.MODE, { area, mode });
    },

    /** Lock a door lock (no PIN needed to lock). */
    async lock(device) {
      await command(ENDPOINTS.DEVICE_CONTROL, {
        area: device.area,
        zone: device.zone,
        device_sid: device.sid,
        device_type: device.type,
        request_value: '1',
      });
    },

    /** Unlock a door lock: the hub asks for a PIN code of the lock. */
    async unlock(device, pinCode) {
      await command(ENDPOINTS.UNLOCK, { area: device.area, zone: device.zone, pincode: pinCode });
    },
  };
}
