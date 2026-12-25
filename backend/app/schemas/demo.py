from __future__ import annotations

from typing import List, Literal

from pydantic import BaseModel, Field


class ReferenceSummary(BaseModel):
    url: str
    title: str = ""
    metaDescription: str = ""
    headings: List[str] = Field(default_factory=list)
    navItems: List[str] = Field(default_factory=list)
    colorHints: List[str] = Field(default_factory=list)
    bodyExcerpt: str = ""


class ExtractSiteRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=300)


class GenerateDemoRequest(BaseModel):
    businessName: str = Field(..., min_length=1, max_length=80)
    industry: str = Field(..., min_length=1, max_length=60)
    description: str = Field(default="", max_length=400)
    services: str = Field(default="", max_length=300)
    contact: str = Field(default="", max_length=120)
    referenceUrl: str = Field(default="", max_length=300)
    referenceMode: Literal["preserve", "rewrite"] = "preserve"
    primaryColor: str = Field(default="#2563eb", max_length=20)
    accentColor: str = Field(default="#06b6d4", max_length=20)
    theme: Literal["light", "dark"] = "light"
