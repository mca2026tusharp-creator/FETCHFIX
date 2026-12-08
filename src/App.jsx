import { useRef, useState } from 'react';
import PinInput from './components/PinInput';
import LookupStatus from './components/LookupStatus';
import LocationResult from './components/LocationResult';
import { runTrackedPinLookup } from './services/pinService';
import './App.css';

function App() {
  const [pinCode, setPinCode] = useState('');
  const [lookupStatus, setLookupStatus] = useState('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [locationData, setLocationData] = useState(null);

  // Tracks the latest lookup request ID without triggering unnecessary re-renders.
  const latestRequestIdRef = useRef(0);

  const handlePinChange = (nextPin) => {
    setPinCode(nextPin);

    // Clear stale error messages when the user edits the PIN code.
    if (lookupStatus === 'error') {
      setLookupStatus('idle');
      setStatusMessage('');
    }
  };

  const handleLookupSubmit = async (event) => {
    event.preventDefault();

    // Allow overlapping lookups: each submission increments latestRequestIdRef
    // so only the most recent request can update city, state, loading, or error UI.
    await runTrackedPinLookup({
      pinCode,
      latestRequestIdRef,
      onStateChange: ({
        lookupStatus: nextStatus,
        statusMessage: nextMessage,
        locationData: nextLocation,
      }) => {
        setLookupStatus(nextStatus);
        setStatusMessage(nextMessage);
        setLocationData(nextLocation);
      },
    });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </div>

            <div className="brand-text">
              <h1 className="brand-title">FETCHFIX</h1>
              <p className="brand-subtitle">Smart PIN Code Lookup</p>
            </div>
          </div>

          <div className="header-badge">
            <span className="header-badge-dot" aria-hidden="true" />
            <span>Checkout Delivery Utility</span>
          </div>
        </div>
      </header>

      <main className="dashboard-main">
        <section className="lookup-card" aria-labelledby="lookup-heading">
          <div className="lookup-card-accent" aria-hidden="true" />

          <div className="lookup-card-body">
            <div className="lookup-card-header">
              <span className="lookup-eyebrow">Delivery Address Verification</span>
              <h2 id="lookup-heading" className="lookup-heading">
                Find Your Location
              </h2>
              <p className="lookup-description">
                Enter your 6-digit PIN code to discover your city and state.
              </p>
            </div>

            <PinInput
              pinCode={pinCode}
              onPinChange={handlePinChange}
              onSubmit={handleLookupSubmit}
              isLoading={lookupStatus === 'loading'}
            />

            <LookupStatus status={lookupStatus} message={statusMessage} />

            <LocationResult location={locationData} />
          </div>
        </section>
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <p className="footer-brand">FETCHFIX – Reliable PIN Code Lookup</p>
          <p className="footer-copyright">
            &copy; {new Date().getFullYear()} FETCHFIX. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;
