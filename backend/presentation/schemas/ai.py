from pydantic import BaseModel, Field


class GenerateCardsRequest(BaseModel):
    # the real limit (30,000 characters) is checked in the use case so the message is friendly;
    # this one only stops absurdly large requests from being read at all
    notes: str = Field(max_length=200_000)
    count: int = Field(default=10, ge=1, le=100)


class DraftCardSchema(BaseModel):
    front: str
    back: str


class GenerateCardsResponse(BaseModel):
    cards: list[DraftCardSchema]
