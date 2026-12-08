/**
 * Mock PIN-Code API simulating Fetch API Response behaviour with realistic,
 * per-PIN variable latencies to allow testing out-of-order responses.
 *
 * Test PIN codes:
 * - Valid (200 OK):
 *     110001 (New Delhi, Delhi)          -> 2000ms (slow, for race-condition demo)
 *     400001 (Mumbai, Maharashtra)       ->  500ms (fast, overtakes 110001)
 *     560001 (Bengaluru, Karnataka)      -> 1200ms
 *     600001 (Chennai, Tamil Nadu)       ->  700ms
 *     700001 (Kolkata, West Bengal)      -> 1500ms
 *     500001 (Hyderabad, Telangana)      ->  600ms
 *     411001 (Pune, Maharashtra)         ->  900ms
 * - Bad Request (400): 000000 (or any PIN starting with "0" / non-6-digit input) -> 600ms
 * - Not Found (404):   999999 (or any unknown 6-digit PIN)                       -> 600ms
 * - Network Error:     888888 (rejected Promise)                                 -> 1400ms
 */

const PIN_DIRECTORY = {
  '110001': { city: 'New Delhi', state: 'Delhi', delayMs: 2000 },
  '400001': { city: 'Mumbai', state: 'Maharashtra', delayMs: 500 },
  '560001': { city: 'Bengaluru', state: 'Karnataka', delayMs: 1200 },
  '600001': { city: 'Chennai', state: 'Tamil Nadu', delayMs: 700 },
  '700001': { city: 'Kolkata', state: 'West Bengal', delayMs: 1500 },
  '500001': { city: 'Hyderabad', state: 'Telangana', delayMs: 600 },
  '411001': { city: 'Pune', state: 'Maharashtra', delayMs: 900 },
};

const NETWORK_ERROR_PIN = '888888';
const NETWORK_ERROR_DELAY_MS = 1400;
const NOT_FOUND_TEST_PIN = '999999';
const DEFAULT_DELAY_MS = 600;

/**
 * Returns the simulated latency (in ms) for a given normalized PIN code.
 *
 * @param {string} normalizedPin
 * @returns {number}
 */
export function getSimulatedDelayForPin(normalizedPin) {
  if (normalizedPin === NETWORK_ERROR_PIN) {
    return NETWORK_ERROR_DELAY_MS;
  }

  if (PIN_DIRECTORY[normalizedPin]) {
    return PIN_DIRECTORY[normalizedPin].delayMs;
  }

  return DEFAULT_DELAY_MS;
}

/**
 * Helper that constructs a Fetch-like Response object.
 * Notice that Fetch resolves (does not reject) for HTTP 4xx/5xx responses,
 * exposing `ok`, `status`, `statusText`, and an async `json()` method.
 */
function createMockResponse(status, statusText, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: () => Promise.resolve(body),
  };
}

/**
 * Simulates fetching location details for a 6-digit Indian PIN code.
 *
 * @param {string} pinCode - The 6-digit PIN code to look up.
 * @param {number} [delayMs] - Optional latency override in milliseconds.
 * @returns {Promise<{ ok: boolean, status: number, statusText: string, json: () => Promise<object> }>}
 */
export function mockFetchPinCode(pinCode, delayMs) {
  const normalizedPin = typeof pinCode === 'string' ? pinCode.trim() : '';
  const effectiveDelay =
    typeof delayMs === 'number' && delayMs >= 0
      ? delayMs
      : getSimulatedDelayForPin(normalizedPin);

  return new Promise((resolve, reject) => {
    setTimeout(() => {
      // 4. Simulate a network failure by rejecting the Promise (like fetch() when offline)
      if (normalizedPin === NETWORK_ERROR_PIN) {
        reject(new TypeError('Failed to fetch: simulated network failure'));
        return;
      }

      // 2. Simulate HTTP 400 Bad Request for malformed PINs or PINs starting with "0" (e.g., 000000)
      if (!/^\d{6}$/.test(normalizedPin) || normalizedPin.startsWith('0')) {
        resolve(
          createMockResponse(400, 'Bad Request', {
            error:
              'Invalid PIN code. Indian PIN codes must be 6 digits and cannot start with 0.',
          })
        );
        return;
      }

      // 3. Simulate HTTP 404 Not Found for the dedicated test PIN or any unknown PIN
      const matchedLocation = PIN_DIRECTORY[normalizedPin];
      if (normalizedPin === NOT_FOUND_TEST_PIN || !matchedLocation) {
        resolve(
          createMockResponse(404, 'Not Found', {
            error: 'PIN code not found',
          })
        );
        return;
      }

      // 1. Simulate HTTP 200 OK with city and state payload
      resolve(
        createMockResponse(200, 'OK', {
          pinCode: normalizedPin,
          city: matchedLocation.city,
          state: matchedLocation.state,
        })
      );
    }, effectiveDelay);
  });
}
