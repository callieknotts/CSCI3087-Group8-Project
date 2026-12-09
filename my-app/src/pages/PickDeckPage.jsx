import { Link, useParams } from 'react-router-dom';
import { useLoad } from '../hooks/useLoad';
import { paths } from '../routes';
import { loadDecksWithSubdecks } from '../utils/loadDecks';
import { MODE_PICKERS } from '../utils/studyModes';
import NotBuiltPage from './NotBuiltPage';
import '../components/Button.css';
import './PickDeckPage.css';

// /study/:mode — "pick a deck, then go straight into this mode". The landing page's mode cards
// lead here after login, so the visitor lands in the mode they clicked, not on the library.
export default function PickDeckPage() {
  const { mode } = useParams();
  const picker = MODE_PICKERS[mode];
  const state = useLoad(loadDecksWithSubdecks, 'pick-deck');

  if (!picker) {
    return <NotBuiltPage title="Page not found" message="That study mode doesn't exist." />;
  }

  return (
    <main className="pick">
      <Link className="pick-back" to={paths.home}>
        ← Library
      </Link>
      <header className="pick-head">
        <span className="pick-kicker">Study mode</span>
        <h1>{picker.title}</h1>
        <p>{picker.blurb} Pick what to study.</p>
      </header>

      {state.status === 'loading' && <p className="pick-message">Loading your decks…</p>}

      {state.status === 'error' && (
        <div className="pick-message" role="alert">
          <p>{state.message}</p>
          <button type="button" className="btn btn-type2" onClick={state.retry}>
            Try again
          </button>
        </div>
      )}

      {state.status === 'ready' && state.data.length === 0 && (
        <div className="pick-empty">
          <p>You don't have any decks yet, so there is nothing to study.</p>
          <div className="pick-empty-actions">
            <Link className="btn btn-type1" to={paths.ai}>
              Make cards with AI mode
            </Link>
            <Link className="btn btn-type2" to={paths.manage}>
              Create a deck
            </Link>
          </div>
        </div>
      )}

      {state.status === 'ready' && state.data.length > 0 && (
        <>
          <Link className="pick-starred" to={picker.starred}>
            <span aria-hidden="true">★</span> All my starred cards
          </Link>
          <ul className="pick-list">
            {state.data.map((deck) => (
              <li key={deck.id} className="pick-deck">
                <div className="pick-row">
                  <div className="pick-name">
                    <strong>{deck.deckname}</strong>
                    {deck.description && <small>{deck.description}</small>}
                  </div>
                  <Link
                    className="btn btn-type1"
                    to={picker.deck(deck.id)}
                    aria-label={`${picker.title}: all of ${deck.deckname}`}
                  >
                    Whole deck
                  </Link>
                </div>
                {deck.subdecks.length > 0 && (
                  <ul className="pick-subs">
                    {deck.subdecks.map((sub) => (
                      <li key={sub.id} className="pick-row pick-row--sub">
                        <span className="pick-name">{sub.subdeckname}</span>
                        <Link
                          className="btn btn-type2"
                          to={picker.subdeck(deck.id, sub.id)}
                          aria-label={`${picker.title}: subdeck ${sub.subdeckname} in ${deck.deckname}`}
                        >
                          This subdeck
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
