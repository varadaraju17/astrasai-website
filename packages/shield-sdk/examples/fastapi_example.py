"""Example FastAPI integration using the zero-dependency Python Shield parity guard."""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

# Reuses backend/app/core/shield_policy.py inside the Astras monorepo.
from app.core.shield_policy import protect_outbound_prompt

app = FastAPI(title="Astras AI Shield FastAPI Example")


class PromptRequest(BaseModel):
    prompt: str
    block_secrets: bool = True


@app.post("/protect")
def protect_prompt(body: PromptRequest) -> dict[str, object]:
    result = protect_outbound_prompt(
        body.prompt,
        block_high_risk_secrets=body.block_secrets,
    )
    if result.blocked:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "Blocked high-risk credential or secret before egress.",
                "categories": result.categories,
            },
        )
    return {
        "protected_text": result.protected_text,
        "categories": result.categories,
    }
