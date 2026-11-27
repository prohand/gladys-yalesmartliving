import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ENDPOINTS,
  YALE_HOST,
  YaleApiError,
  YaleAuthError,
  YaleNetworkError,
  createYaleClient,
  parseServicesHost,
} from '../src/yale/client.js';
import { FAKE_PASSWORD, FAKE_PIN, FAKE_USER, createFakeYaleCloud } from './helpers/fakeYale.js';

function clientFor(cloud, overrides = {}) {
  return createYaleClient({
    username: FAKE_USER,
    password: FAKE_PASSWORD,
    fetchImpl: cloud.fetch,
    ...overrides,
  });
}

test('logs in with the password grant and the app client credentials', async () => {
  const cloud = createFakeYaleCloud();
  await clientFor(cloud).getDevices();
  const login = cloud.requests[0];
  assert.equal(login.path, `/yapi${ENDPOINTS.TOKEN}`);
  assert.equal(login.form.grant_type, 'password');
  assert.equal(login.form.username, FAKE_USER);
  assert.match(login.headers.Authorization, /^Basic /);
});

test('follows the API host announced by /services/', async () => {
  const cloud = createFakeYaleCloud();
  const client = clientFor(cloud);
  await client.getDevices();
  assert.equal(client.host, 'https://mob.yalehomesystem.co.uk/yapi');
});

test('only an https host announced by /services/ is used', () => {
  assert.equal(
    parseServicesHost({ yapi: 'https://example.com/yapi/' }),
    'https://example.com/yapi',
  );
  assert.equal(parseServicesHost({ yapi: 'http://example.com/yapi/' }), null);
  assert.equal(parseServicesHost({ yapi: '' }), null);
  assert.equal(parseServicesHost({}), null);
  assert.equal(parseServicesHost({ yapi: 'not a url' }), null);
});

test('a wrong password is an authentication error, without the password in it', async () => {
  const cloud = createFakeYaleCloud();
  const client = clientFor(cloud, { password: 'wrong secret' });
  await assert.rejects(client.getDevices(), (err) => {
    assert.ok(err instanceof YaleAuthError);
    assert.doesNotMatch(err.message, /wrong secret/);
    return true;
  });
});

test('missing credentials never reach the cloud', async () => {
  const cloud = createFakeYaleCloud();
  await assert.rejects(clientFor(cloud, { password: '' }).getDevices(), YaleAuthError);
  assert.equal(cloud.requests.length, 0);
});

test('an expired token is renewed and the call retried once', async () => {
  const cloud = createFakeYaleCloud();
  const client = clientFor(cloud);
  await client.getDevices();
  cloud.expireTokens();
  const devices = await client.getDevices();
  assert.equal(devices.length, 4);
  const grants = cloud.requests.filter((r) => r.path.endsWith(ENDPOINTS.TOKEN));
  assert.deepEqual(
    grants.map((r) => r.form.grant_type),
    ['password', 'refresh_token'],
  );
});

test('the token is renewed before it expires', async () => {
  const cloud = createFakeYaleCloud();
  let clock = 0;
  const client = clientFor(cloud, { now: () => clock });
  await client.getDevices();
  clock = 3600 * 1000; // the token lives 3600 s
  await client.getDevices();
  assert.equal(cloud.tokensIssued, 2);
});

test('an unreachable cloud is a network error', async () => {
  const cloud = createFakeYaleCloud();
  cloud.offline = true;
  await assert.rejects(clientFor(cloud).getDevices(), YaleNetworkError);
});

test('setMode posts the area and the mode', async () => {
  const cloud = createFakeYaleCloud();
  await clientFor(cloud).setMode(1, 'arm');
  const order = cloud.requests.at(-1);
  assert.equal(order.method, 'POST');
  assert.deepEqual(order.form, { area: '1', mode: 'arm' });
  assert.equal(cloud.mode, 'arm');
});

test('setMode refuses a mode the API does not know, without calling it', async () => {
  const cloud = createFakeYaleCloud();
  await assert.rejects(clientFor(cloud).setMode(1, 'panic'), YaleApiError);
  assert.equal(cloud.requests.length, 0);
});

test('an order answered with another code than 000 is refused', async () => {
  const cloud = createFakeYaleCloud();
  cloud.nextOrderCode = '005';
  await assert.rejects(clientFor(cloud).setMode(1, 'arm'), (err) => {
    assert.ok(err instanceof YaleApiError);
    assert.equal(err.code, '005');
    return true;
  });
  assert.equal(cloud.mode, 'disarm');
});

test('lock and unlock send what the hub expects, the PIN only to unlock', async () => {
  const cloud = createFakeYaleCloud();
  const client = clientFor(cloud);
  const lock = { area: '1', zone: '3', sid: 'RF:00c4d5', type: 'device_type.door_lock' };
  await client.lock(lock);
  assert.deepEqual(cloud.requests.at(-1).form, {
    area: '1',
    zone: '3',
    device_sid: 'RF:00c4d5',
    device_type: 'device_type.door_lock',
    request_value: '1',
  });
  await client.unlock(lock, FAKE_PIN);
  assert.deepEqual(cloud.requests.at(-1).form, { area: '1', zone: '3', pincode: FAKE_PIN });
});

test('a wrong PIN is refused, without the PIN in the error', async () => {
  const cloud = createFakeYaleCloud();
  const lock = { area: '1', zone: '3', sid: 'RF:00c4d5', type: 'device_type.door_lock' };
  await assert.rejects(clientFor(cloud).unlock(lock, '999999'), (err) => {
    assert.doesNotMatch(err.message, /999999/);
    return true;
  });
});

test('the default host is the Yale one, over https', () => {
  assert.match(YALE_HOST, /^https:\/\/mob\.yalehomesystem\.co\.uk\//);
});
