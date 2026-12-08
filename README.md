# Case Study No. 51 – FETCHFIX – DEBUGGING A BROKEN PIN-CODE LOOKUP WIDGET

## 1. Project Overview

**FETCHFIX** is a modern, responsive **PIN-Code Lookup Dashboard** built with React and Vite for an online shopping checkout workflow. A customer enters a 6-digit Indian Postal Index Number (PIN) code, and the application looks up and displays the corresponding **City** and **State**.

This project demonstrates how to debug, redesign the logic of, and thoroughly test a broken asynchronous JavaScript lookup widget. Instead of relying on an external live service, FETCHFIX uses a local Fetch-compatible mock API with realistic per-PIN response delays so that HTTP `200`, `400`, `404`, network failures, loading indicators, and out-of-order race conditions can all be reproduced reliably offline during demonstrations and automated testing.

---

## 2. Problem Statement

On an e-commerce checkout page, users rely on automatic PIN-code lookup to confirm their delivery city and state quickly. However, the original PIN-code lookup widget suffered from several critical JavaScript and UX defects:

- Asynchronous `fetch()` and `response.json()` calls were not awaited properly, causing `Promise` objects or `undefined` values to appear in the UI.
- An accidental assignment (`=`) inside an `if` condition silently corrupted status checks instead of comparing values (`===`).
- HTTP `400` and `404` responses were not distinguished properly because `fetch()` does not reject Promises on HTTP error status codes.
- Accessing the wrong property casing (`data.State` instead of `data.state`) left the state blank.
- Requests fired on every single keystroke without 6-digit validation, wasting network calls and causing error flicker.
- Overlapping requests created a **race condition**, where a slow earlier request could arrive after a faster newer request and overwrite the user's current city and state with stale data.

---

## 3. Objectives

1. Build a clean, responsive checkout-style PIN-code lookup dashboard using React, Vite, HTML, JavaScript, and custom CSS (no CSS frameworks).
2. Simulate all four Fetch API outcomes locally (`200 OK`, `400 Bad Request`, `404 Not Found`, and rejected-Promise network failure) with variable delays.
3. Demonstrate correct usage of `async`/`await`, Promises, `response.ok`, strict status comparisons (`===`), and `await response.json()`.
4. Validate input strictly so API calls are made only when an exact 6-digit numeric PIN code is submitted.
5. Display clear loading (`"Looking up..."`), success, and error states cleanly in the UI.
6. Prevent asynchronous race conditions using a monotonically increasing request ID stored in React `useRef`.
7. Verify all lookup outcomes and out-of-order scenarios through automated tests and a clean production build.

---

## 4. Technologies Used

- **React 19** (`useState`, `useRef`, reusable functional components)
- **Vite 6** (fast development server and production bundler)
- **JavaScript (ES Modules)** (`async`/`await`, Promises, Fetch-style response handling)
- **HTML5** (semantic markup and accessible `aria-live` status regions)
- **Custom CSS3** (CSS custom properties, Flexbox, CSS Grid, responsive media queries — no Tailwind, Bootstrap, or Material UI)
- **Node.js Built-in Test Runner** (`node:test` and `node:assert/strict`, zero extra testing dependencies)

---

## 5. Project Features

- **Modern Checkout Dashboard UI**: Clean blue-and-white palette with header branding (`FETCHFIX – Smart PIN Code Lookup`), main lookup card (`Find Your Location`), reserved status region, initially hidden result card, and footer.
- **Numeric 6-Digit PIN Validation**: Strips non-numeric characters on input, caps length at 6 digits, and blocks API calls for empty or incomplete PINs.
- **Clear Loading Feedback**: Displays `"Looking up..."` with a spinner in the status bar and an inline spinner inside the button while keeping the input and button interactive for overlapping searches.
- **Accurate HTTP & Network Error Handling**: Distinguishes HTTP `400` (invalid PIN format), HTTP `404` (`"PIN code not found"`), unexpected non-2xx statuses, malformed response payloads, and network failures (`"Network problem. Please try again."`).
- **Race-Condition Protection**: Uses a `useRef` request counter so slow earlier responses or errors can never overwrite newer results, newer errors, or an active loading state.
- **Responsive Layout**: Adapts cleanly across desktop, tablet, and mobile viewports.
- **Automated Test Suite**: 8 automated tests covering all four mock API outcomes and six race-condition scenarios.

---

## 6. Original Bugs Identified

During the audit of the broken PIN-code lookup widget, **10 distinct bugs** were identified:

1. Missing `await` before `fetch()`.
2. Missing `await` before `response.json()`.
3. Assignment operator (`=`) used instead of strict comparison (`===`).
4. Incorrect HTTP error handling (assuming `fetch()` rejects on `400`/`404`).
5. Incorrect property capitalization (`data.State` instead of `data.state`).
6. Missing input validation for 6-digit numeric PIN codes.
7. Firing an API request on every keystroke (`onChange`) instead of on valid submission.
8. Missing loading state feedback while a request is in flight.
9. Missing race-condition prevention for overlapping asynchronous requests.
10. Inadequate error handling for network failures, non-JSON bodies, and incomplete payloads.

---

## 7. Explanation of Each Bug

### Bug 1: Missing `await` before `fetch()`

- **What went wrong**: Calling `const response = fetch(url)` without `await` stores a pending `Promise` object instead of the resolved `Response`. Reading `response.status` or calling `response.json()` then fails (`undefined` or `TypeError`).
- **Fix**: Mark the function `async` and always `await` the Fetch call.

```js
// Broken
const response = mockFetchPinCode(pinCode);

// Fixed
const response = await mockFetchPinCode(pinCode);
```

### Bug 2: Missing `await` before `response.json()`

- **What went wrong**: `response.json()` is asynchronous and returns a `Promise`. Without `await`, `data` is a `Promise`, so `data.city` and `data.state` evaluate to `undefined`.
- **Fix**: `await` JSON parsing before reading fields from `data`.

```js
// Broken
const data = response.json();
console.log(data.city); // undefined

// Fixed
const data = await response.json();
console.log(data.city); // "New Delhi"
```

### Bug 3: Assignment Operator (`=`) Instead of Strict Comparison (`===`)

- **What went wrong**: Writing `if (response.status = 404)` **assigns** `404` to `response.status` and always evaluates to truthy (`404`), forcing even valid `200 OK` responses into the error branch!
- **Fix**: Always use strict equality (`===`) when comparing status codes.

```js
// Broken
if (response.status = 404) {
  throw new Error('PIN code not found');
}

// Fixed
if (response.status === 404) {
  throw new PinLookupError('PIN code not found', {
    type: 'NOT_FOUND',
    status: 404,
  });
}
```

### Bug 4: Incorrect HTTP Error Handling

- **What went wrong**: Developers often assume a `try/catch` around `fetch()` catches HTTP `400` and `404` responses. In reality, the Fetch API **resolves** the Promise for HTTP error statuses and sets `response.ok` to `false`.
- **Fix**: Explicitly check `response.status === 400`, `response.status === 404`, and `!response.ok` after awaiting the response.

```js
if (response.status === 400) {
  // Handle invalid PIN code response
}
if (response.status === 404) {
  throw new PinLookupError('PIN code not found', { type: 'NOT_FOUND', status: 404 });
}
if (!response.ok) {
  throw new PinLookupError(`Unable to complete lookup (HTTP ${response.status}).`);
}
```

### Bug 5: Incorrect Capitalization (`data.State` Instead of `data.state`)

- **What went wrong**: JavaScript object keys are case-sensitive. Reading `data.State` when the API returns `{ city: 'New Delhi', state: 'Delhi' }` produces `undefined`, leaving the State field empty.
- **Fix**: Access `data.city` and `data.state` with the exact lowercase keys and validate both strings before rendering.

```js
// Broken
const state = data.State; // undefined

// Fixed
const city = typeof data?.city === 'string' ? data.city.trim() : '';
const state = typeof data?.state === 'string' ? data.state.trim() : '';
if (!city || !state) {
  throw new PinLookupError('Incomplete location data received for this PIN code.');
}
```

### Bug 6: Missing Input Validation

- **What went wrong**: Submitting an empty string, partial digits (`"123"`), or letters (`"11AB01"`) still triggered unnecessary API calls and confusing server errors.
- **Fix**: Restrict input to digits (max 6) in `PinInput.jsx` and validate `/^\d{6}$/` via `isValidPinCode(pinCode)` before calling the API.

```js
const SIX_DIGIT_PIN_REGEX = /^\d{6}$/;

export function isValidPinCode(pinCode) {
  return typeof pinCode === 'string' && SIX_DIGIT_PIN_REGEX.test(pinCode.trim());
}
```

### Bug 7: API Request on Every Keystroke

- **What went wrong**: Triggering a lookup inside `onChange` fires 6 separate requests as the user types `1`, `11`, `110`, `1100`, `11000`, `110001`—wasting bandwidth, flashing 5 invalid-PIN errors, and multiplying race conditions.
- **Fix**: Keep `onChange` strictly for updating controlled input state (`setPinCode`) and clearing stale error banners; trigger the lookup only when the user submits a valid 6-digit PIN via the **Find Location** form.

### Bug 8: Missing Loading State

- **What went wrong**: With no loading indicator during network latency, the UI looked frozen, encouraging users to click repeatedly or think the widget was broken.
- **Fix**: Set `lookupStatus` to `'loading'` and `statusMessage` to `'Looking up...'` as soon as a valid lookup starts, rendering a visible spinner banner inside `LookupStatus.jsx` and an inline button spinner in `PinInput.jsx`.

### Bug 9: Missing Race-Condition Prevention

- **What went wrong**: If Request #1 (`110001`, 2000ms) starts first and Request #2 (`400001`, 500ms) starts immediately after, Request #2 finishes first (`Mumbai`) and Request #1 finishes 1.5 seconds later and overwrites the screen with stale `New Delhi`.
- **Fix**: Track a monotonically increasing request ID in `latestRequestIdRef` (`useRef(0)`). Only update state when `requestId === latestRequestIdRef.current`.

### Bug 10: Inadequate Error Handling

- **What went wrong**: Unhandled Promise rejections, broken JSON bodies, or offline failures caused silent console errors or crashed the UI without telling the user what happened.
- **Fix**: Wrap network calls and JSON parsing in dedicated `try/catch` blocks, classify errors with a custom `PinLookupError`, clear previous results on error, and show user-friendly messages (such as `"Network problem. Please try again."`).

---

## 8. Corrected Implementation

The corrected architecture separates concerns cleanly into three layers:

1. **Mock API Layer (`src/services/mockPinApi.js`)**: Simulates Fetch API responses (`ok`, `status`, `statusText`, async `json()`) and network rejections with per-PIN delays.
2. **Service & Concurrency Layer (`src/services/pinService.js`)**:
   - `isValidPinCode(pinCode)` validates exact 6-digit numeric PINs.
   - `lookupPinCode(pinCode, options)` handles `async`/`await`, HTTP `400`/`404` checks, JSON parsing, payload validation, and network errors.
   - `runTrackedPinLookup({ pinCode, latestRequestIdRef, onStateChange })` enforces request-ID race-condition protection across loading, success, error, and invalid-submission transitions.
3. **UI Components (`src/App.jsx`, `PinInput.jsx`, `LookupStatus.jsx`, `LocationResult.jsx`)**:
   - `App.jsx` owns React state (`pinCode`, `lookupStatus`, `statusMessage`, `locationData`) and `latestRequestIdRef = useRef(0)`.
   - `PinInput.jsx` keeps the input editable and button clickable during loading so overlapping searches can be initiated safely.
   - `LookupStatus.jsx` renders `"Looking up..."`, success, or error banners inside a reserved-height accessible region.
   - `LocationResult.jsx` stays hidden until valid `{ city, state, pinCode }` data is returned.

---

## 9. Mock API Explanation

> **Note:** FETCHFIX uses a **local mock API** (`src/services/mockPinApi.js`) rather than a live external postal API. This keeps the project 100% self-contained, deterministic, and offline-ready for demonstrations and automated tests.

`mockFetchPinCode(pinCode, delayMs)` returns a `new Promise((resolve, reject) => ...)` wrapped around `setTimeout` and replicates real Fetch API semantics:

- **HTTP `200 OK`, `400 Bad Request`, and `404 Not Found`** all **resolve** with a Fetch-like object:
  ```js
  {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: () => Promise.resolve(body),
  }
  ```
- **Network Failure (`888888`)** **rejects** the Promise with `new TypeError('Failed to fetch: simulated network failure')`.
- **Per-PIN Variable Delays**: Different PIN codes resolve at different speeds (e.g., `110001` takes `2000ms`, `400001` takes `500ms`, `888888` takes `1400ms`) so out-of-order arrivals can be observed directly in the browser.

---

## 10. Async/Await and Promise Handling

Every asynchronous step in `lookupPinCode` (`src/services/pinService.js`) follows a clear, sequential flow:

```js
// 1. Await the Fetch-like Promise (only network failures reject here)
let response;
try {
  response = await mockFetchPinCode(normalizedPin, options.delayMs);
} catch {
  throw new PinLookupError('Network problem. Please try again.', {
    type: 'NETWORK_ERROR',
  });
}

// 2. Check HTTP status codes before parsing the success payload
if (response.status === 400) { /* ... */ }
if (response.status === 404) { /* ... */ }
if (!response.ok) { /* ... */ }

// 3. Await JSON parsing asynchronously
const data = await response.json();
```

In `App.jsx`, `handleLookupSubmit` is an `async` event handler that prevents default browser reload and `await`s `runTrackedPinLookup(...)` to keep state transitions predictable and free of unhandled Promise rejections.

---

## 11. HTTP Error Handling

FETCHFIX explicitly distinguishes **network errors** from **HTTP errors**:

| Failure Type | Fetch Behaviour | How `pinService.js` Handles It | Message Shown in UI |
| --- | --- | --- | --- |
| **Network Failure** | Promise **rejects** (`TypeError`) | Caught in `try/catch` around `mockFetchPinCode` | `Network problem. Please try again.` |
| **HTTP 400 Bad Request** | Promise **resolves** (`ok: false`, `status: 400`) | Checked via `response.status === 400`, parses error JSON | `Invalid PIN code. Indian PIN codes must be 6 digits and cannot start with 0.` |
| **HTTP 404 Not Found** | Promise **resolves** (`ok: false`, `status: 404`) | Checked via `response.status === 404` | `PIN code not found` |
| **Other Non-2xx HTTP** | Promise **resolves** (`ok: false`) | Caught by `if (!response.ok)` | `Unable to complete lookup (HTTP <code>). Please try again.` |
| **Malformed / Missing Fields** | Promise **resolves** (`ok: true`, bad payload) | Validated after `await response.json()` | `Incomplete location data received for this PIN code.` |

---

## 12. Race Condition Explanation

A **race condition** happens when two or more asynchronous requests overlap and finish out of order:

```text
Time 0ms    : User searches PIN 110001 (Request #1 — 2000ms delay)
Time 100ms  : User searches PIN 400001 (Request #2 —  500ms delay)
Time 600ms  : Request #2 finishes -> UI displays Mumbai, Maharashtra (400001)
Time 2000ms : Request #1 finishes -> WITHOUT FIX: UI is overwritten with New Delhi, Delhi (110001)!
```

The same bug also occurs when:
- An older failing request rejects after a newer request has already succeeded.
- An older successful request resolves after a newer request has already displayed an error (`404` or `400`).
- An older fast request finishes while a newer slow request is still loading and prematurely clears `"Looking up..."`.

---

## 13. Request-ID Solution

FETCHFIX solves all of these race conditions using a **request counter stored in `useRef`**:

```jsx
// In App.jsx — persists across renders without triggering extra re-renders
const latestRequestIdRef = useRef(0);
```

Inside `runTrackedPinLookup` (`src/services/pinService.js`):

```js
// Increment counter and capture this request's unique ID
latestRequestIdRef.current += 1;
const requestId = latestRequestIdRef.current;

onStateChange({
  lookupStatus: 'loading',
  statusMessage: 'Looking up...',
  locationData: null,
});

try {
  const result = await lookupFn(pinCode);

  // Ignore if a newer request started while this one was in flight
  if (requestId !== latestRequestIdRef.current) {
    return { status: 'stale', requestId, ignored: true };
  }

  onStateChange({
    lookupStatus: 'success',
    statusMessage: 'Location found successfully.',
    locationData: result,
  });
} catch (error) {
  // Apply the exact same check to errors
  if (requestId !== latestRequestIdRef.current) {
    return { status: 'stale', requestId, ignored: true };
  }

  onStateChange({
    lookupStatus: 'error',
    statusMessage: error instanceof PinLookupError
      ? error.message
      : 'Network problem. Please try again.',
    locationData: null,
  });
}
```

With this guard in place, Request #1 (`requestId = 1`) sees `latestRequestIdRef.current === 2` when it arrives at `2000ms` and exits immediately without touching React state.

---

## 14. Project Folder Structure

```text
fetchfix/
  public/
    favicon.svg              # Blue location-pin browser tab icon
  screenshots/
    initial-dashboard.png    # Initial empty PIN lookup dashboard
    loading-state.png        # Active lookup showing "Looking up..." spinner
    successful-lookup.png    # Successful PIN 110001 lookup (New Delhi, Delhi)
    error-state.png          # Not-found error state for PIN 999999
  src/
    components/
      PinInput.jsx           # Controlled numeric 6-digit PIN input and Find Location button
      LookupStatus.jsx       # Reserved aria-live region for loading, success, and error banners
      LocationResult.jsx     # Initially hidden City & State result card with location icon
    services/
      mockPinApi.js          # Fetch-like mock API with 4 outcomes and per-PIN latencies
      pinService.js          # async/await lookup service, validation, and request-ID tracker
    App.jsx                  # Main FETCHFIX dashboard shell using useState and useRef
    App.css                  # Dashboard, card, form, status, result, and responsive styles
    index.css                # Global reset, typography, and blue-and-white CSS variables
    main.jsx                 # React 19 entry point
  tests/
    raceCondition.test.js    # Automated Node test suite (8 tests across API & race conditions)
  .gitignore
  index.html
  package.json
  README.md
  vite.config.js
```

---

## 15. Installation and Setup

### Prerequisites

- **Node.js** (v18+ recommended; verified on Node v26.11.1)
- **npm** (v9+ recommended; verified on npm 11.20.0)

### Steps

```bash
# 1. Navigate into the project directory
cd fetchfix

# 2. Install project dependencies
npm install
```

---

## 16. How to Run the Project

### Start the Development Server

```bash
npm run dev
```

Open the local URL shown in the terminal (by default `http://localhost:5173`) in your browser.

### Build for Production

```bash
npm run build
```

### Preview the Production Build Locally

```bash
npm run preview
```

### Reproducing the Out-of-Order Race Condition in the Browser

1. Enter **`110001`** and click **Find Location** (starts a **2000ms** lookup for New Delhi, Delhi).
2. Immediately replace the input with **`400001`** and click **Find Location** again (starts a **500ms** lookup for Mumbai, Maharashtra).
3. After ~500ms, **Mumbai / Maharashtra** appears.
4. About 1.5 seconds later, the older `110001` request finishes and is ignored—the UI stays on **Mumbai / Maharashtra**.

---

## 17. Test PIN Codes and Expected Results

The table below lists the exact PIN codes supported by `src/services/mockPinApi.js` and `src/services/pinService.js`:

| Test Input | Simulated Delay | HTTP / Outcome | Expected UI Result |
| --- | --- | --- | --- |
| `110001` | 2000ms | `200 OK` | City: **New Delhi**, State: **Delhi** (slow — ideal first request for race-condition demo) |
| `400001` | 500ms | `200 OK` | City: **Mumbai**, State: **Maharashtra** (fast — overtakes `110001`) |
| `560001` | 1200ms | `200 OK` | City: **Bengaluru**, State: **Karnataka** |
| `600001` | 700ms | `200 OK` | City: **Chennai**, State: **Tamil Nadu** |
| `700001` | 1500ms | `200 OK` | City: **Kolkata**, State: **West Bengal** |
| `500001` | 600ms | `200 OK` | City: **Hyderabad**, State: **Telangana** |
| `411001` | 900ms | `200 OK` | City: **Pune**, State: **Maharashtra** |
| `000000` (or any 6-digit PIN starting with `0`) | 600ms | `400 Bad Request` | Error banner: `"Invalid PIN code. Indian PIN codes must be 6 digits and cannot start with 0."` |
| `999999` (or any other unlisted 6-digit PIN) | 600ms | `404 Not Found` | Error banner: `"PIN code not found"` |
| `888888` | 1400ms | Network Error (rejected Promise) | Error banner: `"Network problem. Please try again."` |
| Empty or `< 6` digits (e.g., `123`) | 0ms (no API call) | Client Validation | Error banner: `"Please enter a valid 6-digit PIN code."` (no API request made) |

---

## 18. Automated Testing

FETCHFIX includes an automated test suite in `tests/raceCondition.test.js` powered by Node's built-in `node:test` runner (no third-party test packages required).

### Run All Tests

```bash
npm test
```

### Scenarios Verified (8 Tests)

1. **Mock API Baseline**: Verifies `200 OK`, `400 Bad Request`, `404 Not Found`, Network Error, and per-PIN delays (`110001` = 2000ms, `400001` = 500ms).
2. **Scenario 1**: Single successful lookup (`loading` → `"Looking up..."` → `success` with City & State).
3. **Scenario 2**: Two overlapping successful lookups (`110001` slow 2000ms vs. `400001` fast 500ms) — verifies `400001` finishes first and `110001` is ignored.
4. **Scenario 3**: Older request fails (`888888`) after newer request succeeds (`400001`) — newer result remains intact.
5. **Scenario 4**: Older request succeeds (`110001`) after newer request fails (`999999`) — newer error remains intact.
6. **Scenario 5a**: Five rapid requests fired back-to-back — only the fifth request updates the final UI.
7. **Scenario 5b**: Older fast request (`400001`) finishes while newer slow request (`110001`) is still running — loading state stays active until `110001` finishes.
8. **Scenario 6**: Invalid PIN (`123`) submitted while a valid request is running — makes zero extra API calls, shows validation error, and ignores the stale in-flight response when it arrives.

---

## Application Screenshots

### 1. Initial Dashboard
Initial empty PIN-code lookup interface with the result card hidden.

![Initial Dashboard](screenshots/initial-dashboard.png)

### 2. Loading State
Lookup in progress for PIN `110001`, displaying `"Looking up..."` and the loading spinner.

![Loading State](screenshots/loading-state.png)

### 3. Successful Lookup
Completed lookup for PIN `110001`, showing the success banner along with **New Delhi** and **Delhi**.

![Successful Lookup](screenshots/successful-lookup.png)

### 4. Error State
Completed lookup for unknown PIN `999999`, displaying `"PIN code not found"` with the result section hidden.

![Error State](screenshots/error-state.png)

---

## 20. Learning Outcomes

- Understanding how Promises and `async`/`await` work together when fetching and parsing JSON responses.
- Recognizing why `fetch()` only rejects on network failures and why `response.ok` and strict `response.status === ...` checks are essential for HTTP `400` and `404` handling.
- Spotting subtle JavaScript bugs such as `=` vs. `===` and case-sensitive property names (`data.State` vs. `data.state`).
- Validating user input on the client before triggering network requests and avoiding per-keystroke API spam.
- Preventing asynchronous UI race conditions cleanly in React using `useRef` request counters.
- Writing deterministic automated tests for overlapping asynchronous flows without heavy external tooling.

---

## 21. Conclusion

**FETCHFIX** resolves every defect found in the original broken PIN-code lookup widget and transforms it into a reliable, responsive checkout utility. By separating the mock Fetch API, service-layer error handling, request-ID race-condition tracking, and modular React UI components—and backing them with automated tests—the project provides a clear, practical demonstration of robust asynchronous frontend engineering in React and JavaScript.
