// -----------------------------------------------------------------------------
// The whole integration, wired on the SDK's fake Gladys and a fake Yale cloud,
// with the timers of the refresh loop under the test's control.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { wireIntegration } from '../../src/integration.js';
import { createYaleClient } from '../../src/yale/client.js';
import { FAKE_PASSWORD, FAKE_PIN, FAKE_USER, createFakeYaleCloud } from './fakeYale.js';

export const CONFIG = {
  username: FAKE_USER,
  password: FAKE_PASSWORD,
  lock_pin_code: FAKE_PIN,
  area_id: 1,
  refresh_interval: 60,
};

/** Timers that only run when the test says so. */
export function manualTimers() {
  const pending = new Map();
  let next = 1;
  return {
    setTimer(callback, delay) {
      const id = next++;
      pending.set(id, { callback, delay });
      return id;
    },
    clearTimer(id) {
      pending.delete(id);
    },
    /** The delays of the timers waiting, in creation order. */
    get delays() {
      return [...pending.values()].map((timer) => timer.delay);
    },
    /** Run every timer waiting now. */
    async runAll() {
      const due = [...pending.entries()];
      pending.clear();
      await Promise.all(due.map(([, timer]) => timer.callback()));
    },
  };
}

export async function startIntegration({ config = CONFIG, cloud = createFakeYaleCloud() } = {}) {
  const gladys = createFakeGladys({ config });
  const timers = manualTimers();
  const wired = wireIntegration(gladys, {
    hubOptions: {
      createClient: (options) => createYaleClient({ ...options, fetchImpl: cloud.fetch }),
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    },
  });
  await gladys.connect();
  return { gladys, cloud, timers, ...wired };
}
