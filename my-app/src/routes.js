// Every page address in one place, so the header, the library and the pages that
// other teammates build all link to the same paths.
// `show` ('new' | 'learn' | 'due') is optional: it makes a Repetition session study only that kind
// of card (the New / Learn / Due numbers in the library link to it)
const showQuery = (show) => (show ? `?show=${show}` : '');

export const paths = {
  home: '/',
  manageFor: (id) => `/manage?select=${id}`, // the same page with that deck / subdeck selected
  manage: '/manage', // the "+" page: create / edit decks, subdecks and cards
  profile: '/profile',
  search: '/search', // /search?q=text
  deck: (deckId) => `/decks/${deckId}`,
  subdeck: (deckId, subdeckId) => `/decks/${deckId}/subdecks/${subdeckId}`,
  // flashcard mode: a whole deck (all its subdecks), one subdeck, or every starred card
  deckFlashcards: (deckId) => `/decks/${deckId}/flashcards`,
  subdeckFlashcards: (deckId, subdeckId) => `/decks/${deckId}/subdecks/${subdeckId}/flashcards`,
  starredFlashcards: '/flashcards/starred',
  // the starred cards page (a list you can browse and un-star): every starred card, or only
  // the ones in one deck or one subdeck
  starred: '/starred',
  deckStarred: (deckId) => `/decks/${deckId}/starred`,
  subdeckStarred: (deckId, subdeckId) => `/decks/${deckId}/subdecks/${subdeckId}/starred`,
  // the three extra review modes. Each has a whole deck, one subdeck, and every starred card:
  //   quiz (multiple choice), type-it-out (type single-word answers), front & back (every card
  // asked twice: from its front and from its back)
  deckQuiz: (deckId) => `/decks/${deckId}/quiz`,
  subdeckQuiz: (deckId, subdeckId) => `/decks/${deckId}/subdecks/${subdeckId}/quiz`,
  starredQuiz: '/flashcards/starred/quiz',
  deckTypeIt: (deckId) => `/decks/${deckId}/type-it-out`,
  subdeckTypeIt: (deckId, subdeckId) => `/decks/${deckId}/subdecks/${subdeckId}/type-it-out`,
  starredTypeIt: '/flashcards/starred/type-it-out',
  deckFrontBack: (deckId) => `/decks/${deckId}/front-and-back`,
  subdeckFrontBack: (deckId, subdeckId) => `/decks/${deckId}/subdecks/${subdeckId}/front-and-back`,
  starredFrontBack: '/flashcards/starred/front-and-back',
  starredRepetition: '/flashcards/starred/repetition',
  // repetition mode (spaced repetition): a whole deck or one subdeck
  // AI cards: make flashcards from pasted notes (adds cards, so it is not a review mode).
  // `ai` is the stand-alone AI mode (the wand in the header): the user picks where the cards go.
  // The deck / subdeck versions are opened from the create & edit page, with the place already set.
  ai: '/ai',
  // "pick a deck, then study it in this mode" (where the landing page's mode cards lead after
  // login). mode is one of the keys in utils/studyModes.js's MODE_PICKERS.
  pickDeck: (mode) => `/study/${mode}`,
  deckAiCards: (deckId) => `/decks/${deckId}/ai-cards`,
  subdeckAiCards: (deckId, subdeckId) => `/decks/${deckId}/subdecks/${subdeckId}/ai-cards`,
  deckRepetition: (deckId, show) => `/decks/${deckId}/repetition${showQuery(show)}`,
  subdeckRepetition: (deckId, subdeckId, show) =>
    `/decks/${deckId}/subdecks/${subdeckId}/repetition${showQuery(show)}`,
};
