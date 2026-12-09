from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from entity.flashcardGenerator import (
    GeneratorFailed,
    GeneratorRateLimited,
    GeneratorUnavailable,
)
from presentation.auth import get_current_user
from presentation.dependencies import get_deck_repository, get_flashcard_generator
from presentation.schemas.ai import (
    DraftCardSchema,
    GenerateCardsRequest,
    GenerateCardsResponse,
)
from use_case.cards.generate_cards import GenerateCards

router = APIRouter(prefix="/decks/{deck_id}/ai", tags=["ai"])


# Suggests flashcards from the user's notes. Saves NOTHING: the frontend shows the drafts,
# and the ones the user keeps are saved with the normal POST /decks/{deck_id}/cards/.
@router.post("/cards", response_model=GenerateCardsResponse)
def generate_cards(
    deck_id: UUID,
    data: GenerateCardsRequest,
    deck_repo=Depends(get_deck_repository),
    generator=Depends(get_flashcard_generator),
    current_user=Depends(get_current_user)
):
    try:
        drafts = GenerateCards(deck_repo=deck_repo, generator=generator).execute(
            user_id=current_user.id,
            deck_id=deck_id,
            notes=data.notes,
            count=data.count,
        )
    except ValueError as error:
        status = 404 if str(error) == "Deck not found" else 422
        raise HTTPException(status_code=status, detail=str(error))
    except GeneratorRateLimited as error:
        raise HTTPException(status_code=429, detail=str(error))
    except GeneratorUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except GeneratorFailed as error:
        raise HTTPException(status_code=502, detail=str(error))

    return GenerateCardsResponse(
        cards=[DraftCardSchema(front=d.front, back=d.back) for d in drafts]
    )
