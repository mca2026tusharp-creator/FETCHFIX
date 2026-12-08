import test from 'node:test';
import assert from 'node:assert/strict';
import { getSimulatedDelayForPin } from '../src/services/mockPinApi.js';
import {
  lookupPinCode,
  PinLookupError,
  runTrackedPinLookup,
} from '../src/services/pinService.js';

/**
 * Helper that simulates React component state + useRef(0) for deterministic
 * verification of state transitions during overlapping async requests.
 */
function createHarness() {
  const latestRequestIdRef = { current: 0 };
  const stateHistory = [];
  let currentState = {
    lookupStatus: 'idle',
    statusMessage: '',
    locationData: null,
  };

  const onStateChange = (nextState) => {
    currentState = nextState;
    stateHistory.push({ ...nextState });
  };

  return {
    latestRequestIdRef,
    stateHistory,
    onStateChange,
    getState: () => currentState,
  };
}

test('Mock API preserves all four outcomes and per-PIN race-condition delays', async () => {
  assert.equal(getSimulatedDelayForPin('110001'), 2000);
  assert.equal(getSimulatedDelayForPin('400001'), 500);

  const ok = await lookupPinCode('110001', { delayMs: 10 });
  assert.deepEqual(ok, { pinCode: '110001', city: 'New Delhi', state: 'Delhi' });

  await assert.rejects(
    () => lookupPinCode('000000', { delayMs: 10 }),
    (err) => err instanceof PinLookupError && err.status === 400 && err.type === 'BAD_REQUEST'
  );

  await assert.rejects(
    () => lookupPinCode('999999', { delayMs: 10 }),
    (err) =>
      err instanceof PinLookupError &&
      err.status === 404 &&
      err.message === 'PIN code not found'
  );

  await assert.rejects(
    () => lookupPinCode('888888', { delayMs: 10 }),
    (err) =>
      err instanceof PinLookupError &&
      err.type === 'NETWORK_ERROR' &&
      err.message === 'Network problem. Please try again.'
  );
});

test('Scenario 1: Single successful request updates loading then city and state', async () => {
  const harness = createHarness();

  const outcome = await runTrackedPinLookup({
    pinCode: '110001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: (pin) => lookupPinCode(pin, { delayMs: 40 }),
  });

  assert.equal(outcome.status, 'success');
  assert.equal(outcome.ignored, false);
  assert.equal(harness.stateHistory.length, 2);
  assert.equal(harness.stateHistory[0].lookupStatus, 'loading');
  assert.equal(harness.stateHistory[0].statusMessage, 'Looking up...');
  assert.deepEqual(harness.getState(), {
    lookupStatus: 'success',
    statusMessage: 'Location found successfully.',
    locationData: { pinCode: '110001', city: 'New Delhi', state: 'Delhi' },
  });
});

test('Scenario 2: Two overlapping successful requests (110001 slow 2000ms vs 400001 fast 500ms)', async () => {
  const harness = createHarness();
  const completionOrder = [];

  // Start slow Request #1 (110001, 2000ms default delay)
  const slowRequest = runTrackedPinLookup({
    pinCode: '110001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
  }).then((res) => {
    completionOrder.push('110001');
    return res;
  });

  // Immediately start fast Request #2 (400001, 500ms default delay)
  const fastRequest = runTrackedPinLookup({
    pinCode: '400001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
  }).then((res) => {
    completionOrder.push('400001');
    return res;
  });

  const [slowOutcome, fastOutcome] = await Promise.all([slowRequest, fastRequest]);

  assert.deepEqual(completionOrder, ['400001', '110001']);
  assert.equal(fastOutcome.status, 'success');
  assert.equal(fastOutcome.ignored, false);
  assert.equal(slowOutcome.status, 'stale');
  assert.equal(slowOutcome.ignored, true);

  // Final UI state must remain PIN 400001 (Mumbai, Maharashtra)
  assert.deepEqual(harness.getState(), {
    lookupStatus: 'success',
    statusMessage: 'Location found successfully.',
    locationData: { pinCode: '400001', city: 'Mumbai', state: 'Maharashtra' },
  });
});

test('Scenario 3: Older request fails after newer request succeeds', async () => {
  const harness = createHarness();

  // Older request: network failure with longer delay
  const olderFailingReq = runTrackedPinLookup({
    pinCode: '888888',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: (pin) => lookupPinCode(pin, { delayMs: 140 }),
  });

  // Newer request: fast success
  const newerSuccessReq = runTrackedPinLookup({
    pinCode: '400001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: (pin) => lookupPinCode(pin, { delayMs: 30 }),
  });

  const [olderOutcome, newerOutcome] = await Promise.all([
    olderFailingReq,
    newerSuccessReq,
  ]);

  assert.equal(newerOutcome.status, 'success');
  assert.equal(olderOutcome.status, 'stale');
  assert.equal(olderOutcome.ignored, true);

  // Older failure must NOT overwrite newer success
  assert.deepEqual(harness.getState(), {
    lookupStatus: 'success',
    statusMessage: 'Location found successfully.',
    locationData: { pinCode: '400001', city: 'Mumbai', state: 'Maharashtra' },
  });
});

test('Scenario 4: Older request succeeds after newer request fails', async () => {
  const harness = createHarness();

  // Older request: valid PIN with longer delay
  const olderSuccessReq = runTrackedPinLookup({
    pinCode: '110001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: (pin) => lookupPinCode(pin, { delayMs: 140 }),
  });

  // Newer request: 404 Not Found with shorter delay
  const newerErrorReq = runTrackedPinLookup({
    pinCode: '999999',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: (pin) => lookupPinCode(pin, { delayMs: 30 }),
  });

  const [olderOutcome, newerOutcome] = await Promise.all([
    olderSuccessReq,
    newerErrorReq,
  ]);

  assert.equal(newerOutcome.status, 'error');
  assert.equal(olderOutcome.status, 'stale');
  assert.equal(olderOutcome.ignored, true);

  // Older success must NOT overwrite newer error message
  assert.deepEqual(harness.getState(), {
    lookupStatus: 'error',
    statusMessage: 'PIN code not found',
    locationData: null,
  });
});

test('Scenario 5a: Multiple rapid requests — only the final request updates UI', async () => {
  const harness = createHarness();

  const requests = [
    runTrackedPinLookup({
      pinCode: '110001',
      latestRequestIdRef: harness.latestRequestIdRef,
      onStateChange: harness.onStateChange,
      lookupFn: (pin) => lookupPinCode(pin, { delayMs: 160 }),
    }),
    runTrackedPinLookup({
      pinCode: '888888',
      latestRequestIdRef: harness.latestRequestIdRef,
      onStateChange: harness.onStateChange,
      lookupFn: (pin) => lookupPinCode(pin, { delayMs: 120 }),
    }),
    runTrackedPinLookup({
      pinCode: '000000',
      latestRequestIdRef: harness.latestRequestIdRef,
      onStateChange: harness.onStateChange,
      lookupFn: (pin) => lookupPinCode(pin, { delayMs: 90 }),
    }),
    runTrackedPinLookup({
      pinCode: '700001',
      latestRequestIdRef: harness.latestRequestIdRef,
      onStateChange: harness.onStateChange,
      lookupFn: (pin) => lookupPinCode(pin, { delayMs: 140 }),
    }),
    runTrackedPinLookup({
      pinCode: '560001',
      latestRequestIdRef: harness.latestRequestIdRef,
      onStateChange: harness.onStateChange,
      lookupFn: (pin) => lookupPinCode(pin, { delayMs: 40 }),
    }),
  ];

  const outcomes = await Promise.all(requests);

  for (let i = 0; i < 4; i += 1) {
    assert.equal(outcomes[i].status, 'stale');
    assert.equal(outcomes[i].ignored, true);
  }
  assert.equal(outcomes[4].status, 'success');
  assert.equal(outcomes[4].ignored, false);

  assert.deepEqual(harness.getState(), {
    lookupStatus: 'success',
    statusMessage: 'Location found successfully.',
    locationData: { pinCode: '560001', city: 'Bengaluru', state: 'Karnataka' },
  });
});

test('Scenario 5b: Older fast request cannot clear loading state for newer slow request', async () => {
  const harness = createHarness();

  // Request #1 finishes quickly (30ms)
  const fastOlderReq = runTrackedPinLookup({
    pinCode: '400001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: (pin) => lookupPinCode(pin, { delayMs: 30 }),
  });

  // Request #2 finishes slowly (140ms)
  const slowNewerReq = runTrackedPinLookup({
    pinCode: '110001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: (pin) => lookupPinCode(pin, { delayMs: 140 }),
  });

  // Wait for older fast request to complete while newer slow request is still pending
  const olderOutcome = await fastOlderReq;
  assert.equal(olderOutcome.status, 'stale');
  assert.equal(olderOutcome.ignored, true);

  // Loading indicator MUST remain active for Request #2
  assert.equal(harness.getState().lookupStatus, 'loading');
  assert.equal(harness.getState().statusMessage, 'Looking up...');
  assert.equal(harness.getState().locationData, null);

  // Now wait for Request #2 to finish
  const newerOutcome = await slowNewerReq;
  assert.equal(newerOutcome.status, 'success');
  assert.deepEqual(harness.getState(), {
    lookupStatus: 'success',
    statusMessage: 'Location found successfully.',
    locationData: { pinCode: '110001', city: 'New Delhi', state: 'Delhi' },
  });
});

test('Scenario 6: Invalid PIN submitted while a valid request is running', async () => {
  const harness = createHarness();
  let apiCalls = 0;

  const countedLookup = (pin) => {
    apiCalls += 1;
    return lookupPinCode(pin, { delayMs: 120 });
  };

  // Start valid Request #1
  const inFlightValidReq = runTrackedPinLookup({
    pinCode: '110001',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: countedLookup,
  });

  assert.equal(apiCalls, 1);
  assert.equal(harness.getState().lookupStatus, 'loading');

  // While Request #1 is running, submit an incomplete/invalid PIN
  const invalidOutcome = await runTrackedPinLookup({
    pinCode: '123',
    latestRequestIdRef: harness.latestRequestIdRef,
    onStateChange: harness.onStateChange,
    lookupFn: countedLookup,
  });

  // No second API call should have been made
  assert.equal(apiCalls, 1);
  assert.equal(invalidOutcome.status, 'invalid');
  assert.equal(harness.getState().lookupStatus, 'error');
  assert.equal(
    harness.getState().statusMessage,
    'Please enter a valid 6-digit PIN code.'
  );

  // When Request #1 eventually completes, it must be ignored and NOT overwrite the error
  const olderOutcome = await inFlightValidReq;
  assert.equal(olderOutcome.status, 'stale');
  assert.equal(olderOutcome.ignored, true);

  assert.deepEqual(harness.getState(), {
    lookupStatus: 'error',
    statusMessage: 'Please enter a valid 6-digit PIN code.',
    locationData: null,
  });
});
