from fastapi import FastAPI

from presentation.api.user import router as signup_router
from presentation.api.deck import router as deck_router
from presentation.api.subdeck import router as sub_deck_router
from presentation.api.card import router as card_router
from presentation.api.profile import router as profile_router
from presentation.api.review import router as review_router
from presentation.api.star import router as star_router
from presentation.api.ai import router as ai_router
from infrastructure.database import Base, engine
from starlette.middleware.sessions import SessionMiddleware
import os
app = FastAPI()
# for devolpment i need the table to be created but this does not need to
# exist in the final
Base.metadata.create_all(bind=engine)

app.add_middleware(
    SessionMiddleware,
    secret_key=os.getenv("SESSION_SECRET"),
    session_cookie="session",
    max_age=3600,
    same_site="lax",
    https_only=False,
)
app.include_router(signup_router)
app.include_router(deck_router)
app.include_router(sub_deck_router)
app.include_router(card_router)

app.include_router(profile_router)
app.include_router(review_router)
app.include_router(star_router)
app.include_router(ai_router)
