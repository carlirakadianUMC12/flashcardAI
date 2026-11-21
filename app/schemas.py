"""Model validasi request.

_Base membuang spasi di awal/akhir. _Auth TIDAK, karena spasi di kata sandi
adalah bagian dari kata sandi itu sendiri.
"""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class _Base(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class _Auth(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=False)


class DeckIn(_Base):
    name: str = Field(min_length=1, max_length=100)


class CardIn(_Base):
    question: str = Field(min_length=1, max_length=1000)
    answer: str = Field(min_length=1, max_length=2000)
    tag: str = Field(default="", max_length=50)


class CardsIn(_Base):
    # Satu endpoint untuk kartu manual (1 kartu) dan simpan hasil AI (banyak kartu).
    cards: list[CardIn] = Field(min_length=1, max_length=50)


class GenerateIn(_Base):
    text: str = Field(min_length=1, max_length=15000) 
    count: int = Field(default=5, ge=1, le=15)
    difficulty: Literal["mudah", "sedang", "sulit"] = "sedang"


class ReviewIn(_Base):
    rating: int = Field(ge=1, le=4)  # 1=Again 2=Hard 3=Good 4=Easy


class RegisterIn(_Auth):
    name: str = Field(default="", max_length=50)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class LoginIn(_Auth):
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class ForgotIn(_Auth):
    email: str = Field(min_length=1, max_length=254)
class DeckImportIn(_Base):
    name: str = Field(min_length=1, max_length=100)
    cards: list[CardIn] = Field(min_length=1, max_length=200)

class ResetIn(_Auth):
    token: str = Field(min_length=10, max_length=200)
    password: str = Field(min_length=1, max_length=128)
