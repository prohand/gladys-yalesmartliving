// -----------------------------------------------------------------------------
// A fake Yale cloud, behind a `fetch` the real client is given in the tests.
//
// It plays the endpoints src/yale/client.js calls, keeps the hub in memory
// (mode, devices, health), and records every request so the tests can check
// what was sent. Nothing touches the network.
// -----------------------------------------------------------------------------

export const FAKE_USER = 'owner@example.com';
export const FAKE_PASSWORD = 'correct horse';
export const FAKE_PIN = '123456';

/** The device_status entries of a small hub: two door contacts, one lock. */
export function sampleDevices() {
  return [
    {
      area: '1',
      no: '1',
      address: 'RF:00a1b2',
      type: 'device_type.door_contact',
      name: 'Front door',
      status1: 'device_status.dc_close',
      status_open: [],
    },
    {
      area: '1',
      no: '2',
      address: 'RF:00a1b3',
      type: 'device_type.door_contact',
      name: 'Garden window',
      status1: 'device_status.dc_open',
    },
    {
      area: '1',
      no: '3',
      address: 'RF:00c4d5',
      type: 'device_type.door_lock',
      name: 'Doorman',
      status1: 'device_status.lock',
      minigw_lock_status: '35',
      minigw_configuration_data: '02FF000001000000000000000000000000',
    },
    {
      area: '1',
      no: '4',
      address: 'RF:00e6f7',
      type: 'device_type.pir',
      name: 'Hall PIR',
      status1: '',
    },
  ];
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * @param {object} [options]
 * @param {object[]} [options.devices] device_status entries
 * @param {string} [options.mode] alarm mode of area 1
 * @param {object} [options.status] panel status data
 */
export function createFakeYaleCloud({
  devices = sampleDevices(),
  mode = 'disarm',
  status = {
    acfail: 'main.normal',
    battery: 'main.normal',
    tamper: 'main.normal',
    jam: 'main.normal',
  },
} = {}) {
  const cloud = {
    devices,
    mode,
    status,
    requests: [],
    tokensIssued: 0,
    validTokens: new Set(),
    /** Set to make every request fail at the network level. */
    offline: false,
    /** Set to make the panel status endpoint answer 500. */
    statusBroken: false,
    /** Set to make the next order answer this code instead of 000. */
    nextOrderCode: null,
    /** Expire every access token: the next call gets a 401. */
    expireTokens() {
      cloud.validTokens.clear();
    },
  };

  function issueToken() {
    cloud.tokensIssued += 1;
    const token = `access-${cloud.tokensIssued}`;
    cloud.validTokens.add(token);
    return json(200, {
      access_token: token,
      refresh_token: `refresh-${cloud.tokensIssued}`,
      expires_in: 3600,
      token_type: 'Bearer',
    });
  }

  function orderAnswer() {
    const code = cloud.nextOrderCode ?? '000';
    cloud.nextOrderCode = null;
    return { ok: code === '000', body: { result: code === '000', code, message: 'OK!' } };
  }

  cloud.fetch = async (url, init = {}) => {
    const { pathname } = new URL(url);
    const method = init.method ?? 'GET';
    const form = init.body ? Object.fromEntries(new URLSearchParams(init.body)) : {};
    cloud.requests.push({ method, path: pathname, form, headers: init.headers ?? {} });
    if (cloud.offline) {
      throw new TypeError('fetch failed');
    }
    const path = pathname.replace(/^\/yapi/, '');

    if (path === '/o/token/') {
      if (form.grant_type === 'password') {
        if (form.username !== FAKE_USER || form.password !== FAKE_PASSWORD) {
          return json(400, { error: 'invalid_grant' });
        }
        return issueToken();
      }
      if (form.grant_type === 'refresh_token' && /^refresh-\d+$/.test(form.refresh_token)) {
        return issueToken();
      }
      return json(400, { error: 'invalid_grant' });
    }

    const token = String(init.headers?.Authorization ?? '').replace(/^Bearer /, '');
    if (!cloud.validTokens.has(token)) {
      return json(401, { detail: 'Authentication credentials were not provided.' });
    }

    if (path === '/services/') {
      return json(200, { yapi: 'https://mob.yalehomesystem.co.uk/yapi/' });
    }
    if (path === '/api/panel/device_status/') {
      return json(200, { result: true, code: '000', data: cloud.devices });
    }
    if (path === '/api/panel/status/') {
      if (cloud.statusBroken) {
        return json(500, {});
      }
      return json(200, { result: true, code: '000', data: cloud.status });
    }
    if (path === '/api/panel/mode/' && method === 'GET') {
      return json(200, { result: true, code: '000', data: [{ area: '1', mode: cloud.mode }] });
    }
    if (path === '/api/panel/mode/' && method === 'POST') {
      const answer = orderAnswer();
      if (answer.ok) {
        cloud.mode = form.mode;
      }
      return json(200, answer.body);
    }
    if (path === '/api/panel/device_control/') {
      const answer = orderAnswer();
      if (answer.ok) {
        const lock = cloud.devices.find((device) => device.address === form.device_sid);
        lock.minigw_lock_status = '35';
      }
      return json(200, answer.body);
    }
    if (path === '/api/minigw/unlock/') {
      const answer =
        form.pincode === FAKE_PIN ? orderAnswer() : { ok: false, body: { code: '001' } };
      if (answer.ok) {
        const lock = cloud.devices.find((device) => device.no === form.zone);
        lock.minigw_lock_status = '34';
      }
      return json(200, answer.body);
    }
    return json(404, {});
  };

  return cloud;
}
