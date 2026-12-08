function LocationResult({ location = null }) {
  if (!location) {
    return null;
  }

  const { city, state, pinCode } = location;

  return (
    <section className="location-result" aria-label="Location lookup result">
      <div className="result-header">
        <div className="result-icon-badge" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
        </div>

        <div>
          <h3 className="result-title">Delivery Location Details</h3>
          {pinCode && (
            <p className="result-subtitle">Verified for PIN {pinCode}</p>
          )}
        </div>
      </div>

      <div className="result-grid">
        <div className="result-field">
          <span className="result-field-label">City</span>
          <span className="result-field-value">{city}</span>
        </div>

        <div className="result-field">
          <span className="result-field-label">State</span>
          <span className="result-field-value">{state}</span>
        </div>
      </div>
    </section>
  );
}

export default LocationResult;
