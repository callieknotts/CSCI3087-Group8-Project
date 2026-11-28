import { useEffect, useState } from 'react';
import { formatSeconds, progressFraction } from '../utils/aiTiming';
import '../pages/FlashcardPage.css'; // the .flash-progress bar

// A progress bar for something that takes about `estimate` seconds but can't report its progress
// (the AI making cards). It fills along the estimate and stays under 100% until the page that
// shows it goes away because the work is done.
export default function TimedProgress({ estimate, label = 'Making cards' }) {
  const [elapsed, setElapsed] = useState(0); // seconds since this appeared

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setElapsed((Date.now() - start) / 1000), 200);
    return () => clearInterval(timer);
  }, []);

  const fraction = progressFraction(elapsed, estimate);

  return (
    <div className="ai-progress">
      <div
        className="flash-progress"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
      >
        <span style={{ width: `${fraction * 100}%` }} />
      </div>
      <p className="ai-progress-text">
        {elapsed > estimate
          ? 'Taking a bit longer than usual. Still working…'
          : `${label}… ${formatSeconds(elapsed)} of about ${formatSeconds(estimate)}`}
      </p>
    </div>
  );
}
