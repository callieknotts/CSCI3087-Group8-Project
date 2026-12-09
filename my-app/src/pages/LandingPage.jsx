import { useEffect, useState } from 'react';
import Brand from '../components/Brand';
import Button from '../components/Button';
import './LandingPage.css';
import '../components/Header.css'; // for the light/dark toggle

// What the site offers. This is sample text only: the landing page never calls the API
// and never shows anyone's real cards.
const FEATURES = [
  {
    key: 'flashcards',
    title: 'Flashcards',
    blurb: 'Flip through your cards, shuffle them, and star the hard ones.',
    preview: (
      <div className="landing-mini landing-mini--card">
        <span className="landing-mini-side">Front</span>
        <p>Mitochondria</p>
      </div>
    ),
  },
  {
    key: 'quiz',
    title: 'Quiz',
    blurb: 'Test yourself with multiple choice questions made from your cards.',
    preview: (
      <div className="landing-mini">
        <p className="landing-mini-q">Powerhouse of the cell?</p>
        <span className="landing-mini-opt">Nucleus</span>
        <span className="landing-mini-opt landing-mini-opt--on">Mitochondria</span>
      </div>
    ),
  },
  {
    key: 'type',
    title: 'Type it out',
    blurb: 'Type the answer from memory to lock it in.',
    preview: (
      <div className="landing-mini">
        <p className="landing-mini-q">Photosynthesis happens in…</p>
        <span className="landing-mini-input">chloroplasts|</span>
      </div>
    ),
  },
  {
    key: 'frontback',
    title: 'Front & back',
    blurb: 'Every card is asked twice, once from each side.',
    preview: (
      <div className="landing-mini landing-mini--card">
        <span className="landing-mini-side">Back → Front</span>
        <p>Cell powerhouse</p>
      </div>
    ),
  },
  {
    key: 'repetition',
    title: 'Repetition',
    blurb: 'See New, Learn and Due counts so you review at the right time.',
    preview: (
      <div className="landing-mini landing-mini--counts">
        <span><b>12</b> New</span>
        <span><b>5</b> Learn</span>
        <span><b>8</b> Due</span>
      </div>
    ),
  },
  {
    key: 'ai',
    title: 'AI cards',
    blurb: 'Turn your notes into flashcards in seconds.',
    preview: (
      <div className="landing-mini">
        <p className="landing-mini-q">Paste notes…</p>
        <span className="landing-mini-opt landing-mini-opt--on">✨ Generate cards</span>
      </div>
    ),
  },
];

export default function LandingPage({ onLogin, onSignup }) {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  return (
    <>
      <header className="landing-bar">
        <Brand />
        <div className="landing-bar-actions">
          <Button variant="type2" onClick={onLogin}>
            Log in
          </Button>
          <Button onClick={onSignup}>Sign up</Button>
        </div>
      </header>

      <main className="landing">
        <section className="landing-hero">
          <h1>How do you want to study?</h1>
          <p>
            Build decks, flip through flashcards, quiz yourself, and keep track of what to
            review next, all in one place.
          </p>
          <Button onClick={onSignup}>Sign up for free</Button>
          <p className="landing-have-account">
            Already have an account?{' '}
            <button type="button" className="link-button" onClick={onLogin}>
              Log in
            </button>
          </p>
        </section>

        {/* Everything below is a preview. Clicking any of it asks the visitor to log in. */}
        <section className="landing-features" aria-label="What you can do">
          {FEATURES.map((f) => (
            <button
              key={f.key}
              type="button"
              className="landing-feature"
              onClick={onLogin}
              aria-label={`${f.title}: log in to try it`}
            >
              <span className="landing-feature-title">{f.title}</span>
              <span className="landing-feature-preview" aria-hidden="true">
                {f.preview}
              </span>
              <span className="landing-feature-blurb">{f.blurb}</span>
              <span className="landing-feature-lock" aria-hidden="true">
                🔒 Log in to try
              </span>
            </button>
          ))}
        </section>
      </main>

      {/* Bottom-right: Light/Dark theme toggle */}
      <button
        type="button"
        className="icon-btn floating-btn floating-btn--bottom-right"
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        onClick={toggleTheme}
      >
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </button>
    </>
  );
}
