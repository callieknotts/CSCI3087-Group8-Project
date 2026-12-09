import { paths } from '../routes';

// the study modes in the "Mode" dropdown on a deck page and a subdeck page.
// Add a new mode here and it shows up in both dropdowns.
// Pass the deck id, and the subdeck id too for a subdeck page.
// A mode with `disabled: true` is only a placeholder (it is shown but can't be picked yet).
export function studyModes(deckId, subdeckId) {
  const to = (forDeck, forSubdeck) => (subdeckId ? forSubdeck(deckId, subdeckId) : forDeck(deckId));
  return [
    { label: 'Classic', to: to(paths.deckFlashcards, paths.subdeckFlashcards) },
    { label: 'Repetition', to: to(paths.deckRepetition, paths.subdeckRepetition) },
    { label: 'Quiz', to: to(paths.deckQuiz, paths.subdeckQuiz) },
    { label: 'Type it out', to: to(paths.deckTypeIt, paths.subdeckTypeIt) },
    { label: 'Front & back', to: to(paths.deckFrontBack, paths.subdeckFrontBack) },
  ];
}

// The same modes for "all my starred cards" (the Starred page's "Review mode" dropdown)
export function starredStudyModes() {
  return [
    { label: 'Classic', to: paths.starredFlashcards },
    { label: 'Repetition', to: paths.starredRepetition },
    { label: 'Quiz', to: paths.starredQuiz },
    { label: 'Type it out', to: paths.starredTypeIt },
    { label: 'Front & back', to: paths.starredFrontBack },
  ];
}

// The modes the landing page offers, for the "pick a deck" page they lead to after login
// (/study/:mode). The keys are the landing page's feature keys. Each mode says where a whole
// deck, one subdeck and the starred cards are studied in it.
export const MODE_PICKERS = {
  flashcards: {
    title: 'Flashcards',
    blurb: 'Flip through your cards, shuffle them, and star the hard ones.',
    deck: paths.deckFlashcards,
    subdeck: paths.subdeckFlashcards,
    starred: paths.starredFlashcards,
  },
  quiz: {
    title: 'Quiz',
    blurb: 'Multiple choice questions made from your cards.',
    deck: paths.deckQuiz,
    subdeck: paths.subdeckQuiz,
    starred: paths.starredQuiz,
  },
  type: {
    title: 'Type it out',
    blurb: 'Type the answer from memory to lock it in.',
    deck: paths.deckTypeIt,
    subdeck: paths.subdeckTypeIt,
    starred: paths.starredTypeIt,
  },
  frontback: {
    title: 'Front & back',
    blurb: 'Every card is asked twice, once from each side.',
    deck: paths.deckFrontBack,
    subdeck: paths.subdeckFrontBack,
    starred: paths.starredFrontBack,
  },
  repetition: {
    title: 'Repetition',
    blurb: 'Review each card right when it is due.',
    deck: (deckId) => paths.deckRepetition(deckId),
    subdeck: (deckId, subdeckId) => paths.subdeckRepetition(deckId, subdeckId),
    starred: paths.starredRepetition,
  },
};

// Where a landing page feature card leads once the visitor has logged in. AI mode makes cards
// rather than studying them, so it opens its own page; the other modes open their deck picker.
export function afterLoginPath(featureKey) {
  if (featureKey === 'ai') return paths.ai;
  if (MODE_PICKERS[featureKey]) return paths.pickDeck(featureKey);
  return null;
}
