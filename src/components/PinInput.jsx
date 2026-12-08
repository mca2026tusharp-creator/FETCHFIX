function PinInput({ pinCode, onPinChange, onSubmit, isLoading = false }) {
  const handleInputChange = (event) => {
    const numericValue = event.target.value.replace(/\D/g, '').slice(0, 6);
    onPinChange(numericValue);
  };

  return (
    <form className="pin-form" onSubmit={onSubmit} noValidate>
      <label className="pin-label" htmlFor="pin-code-input">
        Indian Postal PIN Code
      </label>

      <div className="pin-input-row">
        <div className="pin-input-wrapper">
          <svg
            className="pin-input-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>

          <input
            id="pin-code-input"
            name="pinCode"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="postal-code"
            className="pin-input"
            placeholder="Enter 6-digit PIN code"
            value={pinCode}
            onChange={handleInputChange}
            aria-describedby="pin-helper"
          />
        </div>

        <button
          type="submit"
          className="find-location-btn"
          aria-busy={isLoading}
        >
          {isLoading ? (
            <span className="btn-spinner" aria-hidden="true" />
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          )}
          <span>Find Location</span>
        </button>
      </div>

      <p id="pin-helper" className="pin-helper-text">
        Enter a 6-digit numeric Indian PIN code (for example, 110001).
      </p>
    </form>
  );
}

export default PinInput;
