function LookupStatus({ status = 'idle', message = '' }) {
  const showBanner = status !== 'idle' && Boolean(message);

  return (
    <section
      className="status-region"
      role="status"
      aria-live="polite"
      aria-label="Lookup status"
    >
      {showBanner && (
        <div className={`status-banner status-banner--${status}`}>
          {status === 'loading' && (
            <span className="status-spinner" aria-hidden="true" />
          )}

          {status === 'success' && (
            <svg
              className="status-banner-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          )}

          {status === 'error' && (
            <svg
              className="status-banner-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          )}

          <span>{message}</span>
        </div>
      )}
    </section>
  );
}

export default LookupStatus;
