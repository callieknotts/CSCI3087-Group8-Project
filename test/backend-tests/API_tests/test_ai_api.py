import pytest
from fastapi.testclient import TestClient

from backend.main import app
from entity.flashcardGenerator import (
    DraftCard,
    FlashcardGenerator,
    GeneratorRateLimited,
    GeneratorUnavailable,
)
from presentation.dependencies import get_flashcard_generator


class FakeGenerator(FlashcardGenerator):
    def __init__(self, drafts=(), error=None):
        self.drafts, self.error = list(drafts), error

    def generate(self, notes, count):
        if self.error:
            raise self.error
        return self.drafts


@pytest.fixture
def fake_ai():
    """Swaps the real Gemini generator for a fake one, so no test ever calls Google."""
    holder = {"generator": FakeGenerator([DraftCard("Q1", "A1"), DraftCard("Q2", "A2")])}
    app.dependency_overrides[get_flashcard_generator] = lambda: holder["generator"]
    yield holder
    app.dependency_overrides.pop(get_flashcard_generator, None)


def logged_in_deck(client: TestClient) -> str:
    client.post("/users/", json={
        "name": "Dylan", "email": "dylan@example.com",
        "username": "dylan123", "password": "password123P!",
    })
    client.post("/users/auth/login", json={"login": "dylan123", "password": "password123P!"})
    deck = client.post("/decks/", json={"deckname": "Biology", "description": "bio"})
    return deck.json()["id"]


def test_generates_draft_cards_and_saves_nothing(client, fake_ai):
    deck_id = logged_in_deck(client)

    res = client.post(f"/decks/{deck_id}/ai/cards", json={"notes": "Cells are small.", "count": 2})

    assert res.status_code == 200
    assert res.json() == {"cards": [{"front": "Q1", "back": "A1"}, {"front": "Q2", "back": "A2"}]}
    assert client.get(f"/decks/{deck_id}/cards/").json() == []  # drafts are not saved


def test_needs_a_login(client, fake_ai):
    res = client.post(
        "/decks/00000000-0000-0000-0000-000000000000/ai/cards", json={"notes": "x"}
    )
    assert res.status_code == 401


def test_unknown_deck_is_404(client, fake_ai):
    logged_in_deck(client)

    res = client.post(
        "/decks/00000000-0000-0000-0000-000000000000/ai/cards", json={"notes": "x"}
    )
    assert res.status_code == 404


def test_empty_notes_are_422(client, fake_ai):
    deck_id = logged_in_deck(client)

    res = client.post(f"/decks/{deck_id}/ai/cards", json={"notes": "   "})

    assert res.status_code == 422


def test_a_busy_ai_is_429_and_a_missing_key_is_503(client, fake_ai):
    deck_id = logged_in_deck(client)

    fake_ai["generator"] = FakeGenerator(error=GeneratorRateLimited("busy"))
    assert client.post(f"/decks/{deck_id}/ai/cards", json={"notes": "x"}).status_code == 429

    fake_ai["generator"] = FakeGenerator(error=GeneratorUnavailable("no key"))
    assert client.post(f"/decks/{deck_id}/ai/cards", json={"notes": "x"}).status_code == 503
