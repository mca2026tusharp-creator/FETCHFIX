import { mockFetchPinCode } from './mockPinApi.js';

const SIX_DIGIT_PIN_REGEX = /^\d{6}$/;

/**
 * Custom error class that distinguishes HTTP/API errors from network failures.
 */
export class PinLookupError extends Error {
  constructor(message, { type = 'UNKNOWN_ERROR', status = null } = {}) {
    super(message);
    this.name = 'PinLookupError';
    this.type = type;
    this.status = status;
  }
}

/**
 * Checks whether a value is an exact 6-digit numeric PIN code.
 *
 * @param {string} pinCode
 * @returns {boolean}
 */
export function isValidPinCode(pinCode) {
  return typeof pinCode === 'string' && SIX_DIGIT_PIN_REGEX.test(pinCode.trim());
}

/**
 * Safely parses JSON from a Fetch-like response without masking the original HTTP error.
 */
async function safeParseJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Fetches and validates city/state details for a 6-digit Indian PIN code.
 *
 * Demonstrates standard Fetch API error-handling rules:
 * 1. Network failures reject the Promise and are caught in the `try/catch` block.
 * 2. HTTP errors (400, 404, etc.) resolve the Promise with `response.ok === false`,
 *    so `response.status` and `response.ok` must be checked explicitly.
 *
 * @param {string} pinCode - A 6-digit numeric Indian PIN code.
 * @param {{ delayMs?: number }} [options] - Optional settings (e.g., custom delay for tests).
 * @returns {Promise<{ pinCode: string, city: string, state: string }>}
 */
export async function lookupPinCode(pinCode, options = {}) {
  const normalizedPin = typeof pinCode === 'string' ? pinCode.trim() : '';

  if (!isValidPinCode(normalizedPin)) {
    throw new PinLookupError('Please enter a valid 6-digit PIN code.', {
      type: 'VALIDATION_ERROR',
    });
  }

  let response;

  // Step 1: Await the Fetch-like Promise. Only network/transport failures reject here.
  try {
    response = await mockFetchPinCode(normalizedPin, options.delayMs);
  } catch {
    throw new PinLookupError('Network problem. Please try again.', {
      type: 'NETWORK_ERROR',
    });
  }

  // Step 2: Check HTTP status codes explicitly using strict equality (===).
  if (response.status === 400) {
    const errorPayload = await safeParseJson(response);
    const badRequestMessage =
      errorPayload && typeof errorPayload.error === 'string'
        ? errorPayload.error
        : 'Invalid PIN code. Please check the number and try again.';

    throw new PinLookupError(badRequestMessage, {
      type: 'BAD_REQUEST',
      status: 400,
    });
  }

  if (response.status === 404) {
    throw new PinLookupError('PIN code not found', {
      type: 'NOT_FOUND',
      status: 404,
    });
  }

  // Catch-all for any other unexpected non-2xx HTTP status.
  if (!response.ok) {
    throw new PinLookupError(
      `Unable to complete lookup (HTTP ${response.status}). Please try again.`,
      {
        type: 'HTTP_ERROR',
        status: response.status,
      }
    );
  }

  // Step 3: Parse the JSON response body asynchronously.
  let data;
  try {
    data = await response.json();
  } catch {
    throw new PinLookupError('Received an unreadable response from the server.', {
      type: 'INVALID_DATA',
      status: response.status,
    });
  }

  // Step 4: Validate the returned city and state fields before passing them to the UI.
  const city = typeof data?.city === 'string' ? data.city.trim() : '';
  const state = typeof data?.state === 'string' ? data.state.trim() : '';

  if (!city || !state) {
    throw new PinLookupError('Incomplete location data received for this PIN code.', {
      type: 'INVALID_DATA',
      status: response.status,
    });
  }

  return {
    pinCode: normalizedPin,
    city,
    state,
  };
}

/**
 * Coordinates an asynchronous PIN-code lookup using a monotonically increasing
 * request counter (stored in a React ref object: `{ current: number }`).
 *
 * Race-condition problem:
 * When a user starts Request #1 (slow, e.g., 2000ms) and then starts Request #2
 * (fast, e.g., 500ms) before Request #1 finishes, Request #2 resolves first and
 * displays its location. When Request #1 resolves 1500ms later, naive code would
 * overwrite the newer location (or clear/overwrite loading & error states) with
 * stale data from Request #1.
 *
 * Solution:
 * Every lookup increments `latestRequestIdRef.current` and captures its own
 * `requestId`. Before applying any success or error update, we verify
 * `requestId === latestRequestIdRef.current`. Outdated responses and errors are
 * ignored completely so only the latest request controls UI state.
 *
 * @param {object} params
 * @param {string} params.pinCode - Current PIN code entered by the user.
 * @param {{ current: number }} params.latestRequestIdRef - Mutable ref tracking the latest request ID.
 * @param {(state: { lookupStatus: string, statusMessage: string, locationData: object | null }) => void} params.onStateChange
 * @param {(pinCode: string) => Promise<{ pinCode: string, city: string, state: string }>} [params.lookupFn=lookupPinCode]
 * @returns {Promise<{ status: 'invalid' | 'stale' | 'success' | 'error', requestId: number, ignored: boolean, data?: object, error?: string }>}
 */
export async function runTrackedPinLookup({
  pinCode,
  latestRequestIdRef,
  onStateChange,
  lookupFn = lookupPinCode,
}) {
  // Block API calls for empty, incomplete, or malformed PIN inputs.
  // Incrementing the counter invalidates any older in-flight request so its
  // late response cannot overwrite this validation error later.
  if (!isValidPinCode(pinCode)) {
    latestRequestIdRef.current += 1;
    const requestId = latestRequestIdRef.current;

    onStateChange({
      lookupStatus: 'error',
      statusMessage: 'Please enter a valid 6-digit PIN code.',
      locationData: null,
    });

    return { status: 'invalid', requestId, ignored: false };
  }

  // Assign a unique request ID for this lookup.
  latestRequestIdRef.current += 1;
  const requestId = latestRequestIdRef.current;

  // Clear previous results/errors and start the loading indicator for this latest request.
  onStateChange({
    lookupStatus: 'loading',
    statusMessage: 'Looking up...',
    locationData: null,
  });

  try {
    const result = await lookupFn(pinCode);

    // Discard stale responses: a newer request has superseded this one.
    if (requestId !== latestRequestIdRef.current) {
      return { status: 'stale', requestId, ignored: true };
    }

    onStateChange({
      lookupStatus: 'success',
      statusMessage: 'Location found successfully.',
      locationData: result,
    });

    return { status: 'success', requestId, ignored: false, data: result };
  } catch (error) {
    // Discard stale errors with the exact same check so an outdated failure
    // cannot clear a newer loading state or overwrite a newer result/error.
    if (requestId !== latestRequestIdRef.current) {
      return { status: 'stale', requestId, ignored: true };
    }

    const message =
      error instanceof PinLookupError
        ? error.message
        : 'Network problem. Please try again.';

    onStateChange({
      lookupStatus: 'error',
      statusMessage: message,
      locationData: null,
    });

    return { status: 'error', requestId, ignored: false, error: message };
  }
}
