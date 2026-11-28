from uuid import UUID

from entity.flashcardGenerator import DraftCard, FlashcardGenerator, GeneratorFailed
from entity.repo.deckRepo import DeckRepository

MAX_NOTES_CHARS = 30_000
MAX_CARDS = 100
MAX_SIDE_CHARS = 500  # a longer side is not a flashcard; the saved card must stay readable


class GenerateCards:
    """Turns a user's notes into DRAFT cards. Nothing is saved here: the user checks and
    edits the drafts first, and the frontend then saves the ones they keep with the normal
    create-card request."""

    def __init__(self, deck_repo: DeckRepository, generator: FlashcardGenerator):
        self.deck_repo = deck_repo
        self.generator = generator

    def execute(
        self,
        user_id: UUID,
        deck_id: UUID,
        notes: str,
        count: int = 10
    ) -> list[DraftCard]:
        deck = self.deck_repo.get(user_id=user_id, deck_id=deck_id)
        if deck is None:
            raise ValueError("Deck not found")

        notes = (notes or "").strip()
        if not notes:
            raise ValueError("Paste some notes first.")
        if len(notes) > MAX_NOTES_CHARS:
            raise ValueError(
                f"Those notes are too long ({len(notes):,} characters). "
                f"The limit is {MAX_NOTES_CHARS:,}: try one topic at a time."
            )
        count = max(1, min(int(count), MAX_CARDS))

        drafts = self.generator.generate(notes, count)

        # never trust the AI's output: tidy it, drop empty / too-long / repeated cards
        cleaned, seen = [], set()
        for draft in drafts:
            front, back = draft.front.strip(), draft.back.strip()
            if not front or not back:
                continue
            if len(front) > MAX_SIDE_CHARS or len(back) > MAX_SIDE_CHARS:
                continue
            key = front.casefold()
            if key in seen:
                continue
            seen.add(key)
            cleaned.append(DraftCard(front=front, back=back))
            if len(cleaned) == count:
                break

        if not cleaned:
            raise GeneratorFailed(
                "No flashcards could be made from those notes. Try adding more detail."
            )
        return cleaned
