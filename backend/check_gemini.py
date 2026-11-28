"""Checks that your Gemini setup works, using the same code the app uses.

Run it from the backend folder, with GEMINI_API_KEY set in backend/.env:

    python check_gemini.py
"""
from dotenv import load_dotenv

load_dotenv()

from entity.flashcardGenerator import (  # noqa: E402
    GeneratorFailed,
    GeneratorRateLimited,
    GeneratorUnavailable,
)
from infrastructure.ai.gemini_flashcard_generator import GeminiFlashcardGenerator  # noqa: E402

NOTES = """\
Mitosis is cell division that makes two identical cells. Meiosis makes four cells with half
the chromosomes and is used to make gametes. The nucleus holds the cell's DNA.
"""

generator = GeminiFlashcardGenerator()
print(f"Using model: {generator.model}")

try:
    cards = generator.generate(NOTES, 3)
except (GeneratorUnavailable, GeneratorRateLimited, GeneratorFailed) as error:
    print(f"Not working yet: {error}")
else:
    print("It works! Cards made:")
    for card in cards:
        print(f"  Q: {card.front}\n  A: {card.back}\n")
