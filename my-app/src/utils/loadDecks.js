import { listDecks, listSubdecks } from '../api/decksApi';

// Every deck with its subdecks. The backend answers "this deck has no subdecks" with an
// error (HTTP 500) instead of an empty list, so a 500 here means "no subdecks".
export async function loadDecksWithSubdecks() {
  const decks = await listDecks();
  return Promise.all(
    decks.map(async (deck) => {
      let subdecks = [];
      try {
        subdecks = await listSubdecks(deck.id);
      } catch (err) {
        if (err.status !== 500) throw err;
      }
      return { ...deck, subdecks };
    }),
  );
}
