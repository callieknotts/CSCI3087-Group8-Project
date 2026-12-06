import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { listDecks, listSubdecks, listCards } from '../api/decksApi';
import { useLoad } from '../hooks/useLoad';
import { paths } from '../routes';
import { searchEverything } from '../utils/searchLibrary';
import './DetailPage.css';
import './SearchPage.css';

const MAX_CARDS = 50; // the list of matching cards stops here so a short word can't flood the page

// Loads every deck, subdeck and card once, so searching again never needs the server.
// The backend answers "this deck has no subdecks" with a 500, so a 500 there means "none".
async function loadEverything() {
  const decks = await listDecks();

  const perDeck = await Promise.all(
    decks.map(async (deck) => {
      let subdecks = [];
      try {
        subdecks = await listSubdecks(deck.id);
      } catch (err) {
        if (err.status !== 500) throw err;
      }
      const cards = await listCards(deck.id);
      return { subdecks, cards };
    }),
  );

  return {
    decks,
    subdecks: perDeck.flatMap((entry) => entry.subdecks),
    cards: perDeck.flatMap((entry) => entry.cards),
  };
}

// a short piece of text for a result: front and back of the card, cut if long
function clip(text, length = 140) {
  const value = String(text ?? '').trim();
  return value.length > length ? `${value.slice(0, length).trimEnd()}…` : value;
}

// The page the header's search box opens: /search?q=text
export default function SearchPage() {
  const [params] = useSearchParams();
  const query = (params.get('q') ?? '').trim();

  const state = useLoad(loadEverything, 'everything');

  const results = useMemo(
    () => (state.status === 'ready' && query ? searchEverything(state.data, query) : null),
    [state.status, state.data, query],
  );

  if (!query) {
    return (
      <main className="detail">
        <h1>Search</h1>
        <p className="detail-message">Type something in the search box at the top.</p>
      </main>
    );
  }

  if (state.status === 'loading') {
    return (
      <main className="detail">
        <h1>Search</h1>
        <p className="detail-message">Searching your library…</p>
      </main>
    );
  }

  if (state.status === 'error') {
    return (
      <main className="detail">
        <h1>Search</h1>
        <div className="detail-message" role="alert">
          <p>{state.message}</p>
          <button type="button" className="link-button" onClick={state.retry}>
            Try again
          </button>
        </div>
      </main>
    );
  }

  const total = results.decks.length + results.subdecks.length + results.cards.length;
  const shownCards = results.cards.slice(0, MAX_CARDS);

  return (
    <main className="detail search-page">
      <h1>Search</h1>
      <p className="detail-meta">
        {total === 0
          ? `Nothing matches “${query}”.`
          : `${total} ${total === 1 ? 'result' : 'results'} for “${query}”`}
      </p>

      {results.decks.length > 0 && (
        <section className="detail-section" aria-label="Decks">
          <h2 className="search-heading">Decks</h2>
          <ul className="search-list">
            {results.decks.map((deck) => (
              <li key={deck.id}>
                <Link className="search-result" to={paths.deck(deck.id)}>
                  <strong>{deck.deckname}</strong>
                  {deck.description && <span>{clip(deck.description)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {results.subdecks.length > 0 && (
        <section className="detail-section" aria-label="Subdecks">
          <h2 className="search-heading">Subdecks</h2>
          <ul className="search-list">
            {results.subdecks.map((sub) => (
              <li key={sub.id}>
                <Link className="search-result" to={paths.subdeck(sub.deck_id, sub.id)}>
                  <strong>{sub.subdeckname}</strong>
                  <span>in {sub.deckname}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {results.cards.length > 0 && (
        <section className="detail-section" aria-label="Cards">
          <h2 className="search-heading">Cards</h2>
          <ul className="search-list">
            {shownCards.map((card) => (
              <li key={card.id}>
                <Link
                  className="search-result"
                  to={
                    card.subdeck_id
                      ? paths.subdeck(card.deck_id, card.subdeck_id)
                      : paths.deck(card.deck_id)
                  }
                >
                  <strong>{clip(card.content?.front?.text) || '(image)'}</strong>
                  <span>{clip(card.content?.back?.text) || '(image)'}</span>
                  <small>
                    {card.deckname}
                    {card.subdeckname ? ` › ${card.subdeckname}` : ''}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
          {results.cards.length > MAX_CARDS && (
            <p className="detail-meta">
              Showing the first {MAX_CARDS} of {results.cards.length} matching cards. Add more
              words to narrow it down.
            </p>
          )}
        </section>
      )}
    </main>
  );
}
