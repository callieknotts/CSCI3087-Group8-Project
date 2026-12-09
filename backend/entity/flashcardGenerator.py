from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class DraftCard:
    """A card the AI suggested. It is NOT saved: the user reviews it first."""
    front: str
    back: str


class GeneratorUnavailable(Exception):
    """The AI is not set up on this server (no API key) or the key was refused."""


class GeneratorRateLimited(Exception):
    """The AI service says we are asking too often. Try again in a bit."""


class GeneratorFailed(Exception):
    """The AI answered, but not with usable cards (or the request failed)."""


class FlashcardGenerator(ABC):

    @abstractmethod
    def generate(self, notes: str, count: int) -> list[DraftCard]:
        """Turn study notes into at most `count` draft cards.

        Raises GeneratorUnavailable, GeneratorRateLimited or GeneratorFailed.
        """
        pass
