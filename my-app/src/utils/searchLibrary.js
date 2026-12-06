// Search that runs in the browser (the backend has no search yet). Everything is a
// case-insensitive "contains" match, and several words must ALL appear (in any order).

function words(query) {
  return String(query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

// true when every word of the query is somewhere in the text (an empty query matches all)
export function matches(text, query) {
  const wanted = words(query);
  if (wanted.length === 0) return true;
  const haystack = String(text ?? '').toLowerCase();
  return wanted.every((word) => haystack.includes(word));
}

// For the homepage box. `library` is the list of decks, each with its `subdecks`.
// A deck stays if its name or description matches (then all of its subdecks stay), or if
// some of its subdecks match (then only those stay). `autoOpen` holds the ids of decks that
// are shown because a subdeck matched, so the page can open them.
export function filterLibrary(library, query) {
  if (words(query).length === 0) return { decks: library, autoOpen: new Set() };

  const decks = [];
  const autoOpen = new Set();

  for (const deck of library) {
    if (matches(`${deck.deckname} ${deck.description ?? ''}`, query)) {
      decks.push(deck);
      continue;
    }
    const subdecks = deck.subdecks.filter((sub) => matches(sub.subdeckname, query));
    if (subdecks.length > 0) {
      decks.push({ ...deck, subdecks });
      autoOpen.add(deck.id);
    }
  }

  return { decks, autoOpen };
}

// For the Search page. `data` is { decks, subdecks, cards }: subdecks and cards are flat
// lists (every subdeck / card of every deck, each knowing its deck_id).
// Returns the decks, subdecks and cards that match, each with the names needed to show it.
export function searchEverything(data, query) {
  const deckById = new Map(data.decks.map((deck) => [deck.id, deck]));
  const subdeckById = new Map(data.subdecks.map((sub) => [sub.id, sub]));

  const decks = data.decks.filter((deck) =>
    matches(`${deck.deckname} ${deck.description ?? ''}`, query),
  );

  const subdecks = data.subdecks
    .filter((sub) => matches(sub.subdeckname, query))
    .map((sub) => ({ ...sub, deckname: deckById.get(sub.deck_id)?.deckname ?? '' }));

  const cards = data.cards
    .filter((card) =>
      matches(`${card.content?.front?.text ?? ''} ${card.content?.back?.text ?? ''}`, query),
    )
    .map((card) => ({
      ...card,
      deckname: deckById.get(card.deck_id)?.deckname ?? '',
      subdeckname: card.subdeck_id ? (subdeckById.get(card.subdeck_id)?.subdeckname ?? '') : '',
    }));

  return { decks, subdecks, cards };
}
