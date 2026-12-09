// Estimating how long the AI takes to make cards, for the progress bar on the AI cards page.
//
// The AI sends back all the cards in ONE answer, so there is no real progress to show while it
// works. Instead we guess how long it will take, fill the bar over that time, and keep it just
// below 100% until the answer really arrives. The guess starts from a rough formula and then
// adjusts itself to how fast the AI actually was for this user the last few times.

const SPEED_KEY = 'ai-cards-speed'; // remembered in this browser only
const MIN_SPEED = 0.3;
const MAX_SPEED = 4;

const clampSpeed = (value) => Math.min(MAX_SPEED, Math.max(MIN_SPEED, value));

// the starting guess, in seconds: a few seconds to start, then more for more cards and more notes
export function baselineSeconds(count, notesChars) {
  return 5 + count * 0.4 + notesChars / 4000;
}

// how much faster (< 1) or slower (> 1) than the starting guess the AI has been for this user
export function loadSpeed() {
  try {
    const value = Number(localStorage.getItem(SPEED_KEY));
    return Number.isFinite(value) && value > 0 ? clampSpeed(value) : 1;
  } catch {
    return 1; // storage can be blocked: just use the starting guess
  }
}

// after a run: blend how long it really took into the remembered speed (half old, half new)
export function saveSpeed(actualSeconds, baseline) {
  try {
    if (!(actualSeconds > 0) || !(baseline > 0)) return;
    const next = loadSpeed() * 0.5 + (actualSeconds / baseline) * 0.5;
    localStorage.setItem(SPEED_KEY, String(clampSpeed(next)));
  } catch {
    // nothing to do: the estimate just won't improve
  }
}

export function estimateSeconds(count, notesChars, speed = loadSpeed()) {
  return Math.max(3, Math.round(baselineSeconds(count, notesChars) * speed));
}

// How full the bar is after `elapsed` seconds: it is about 94% full at the estimated time and
// creeps toward (but never reaches) 99% after that, so it never claims to be finished early.
export function progressFraction(elapsed, estimate) {
  if (!(elapsed > 0) || !(estimate > 0)) return 0;
  return 0.99 * (1 - Math.exp((-3 * elapsed) / estimate));
}

export function formatSeconds(seconds) {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} ${total === 1 ? 'second' : 'seconds'}`;
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}
