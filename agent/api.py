"""
Agent - AI-powered personalized learning plan generator
FastAPI implementation
"""

from auth import get_user_id_from_claims, verify_bearer
from config import GROQ_API_KEY
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from graph import run_learning_plan_generator
from pydantic import BaseModel, Field

verified_claims = Depends(verify_bearer)

api = FastAPI(
    title="Learning Plan Generator API",
    description="API for AI-powered personalized Japanese learning plan generation",
    version="2.0.0",
)

api.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def check_api_keys():
    """Check if required API keys are set."""
    api_keys = {
        "GROQ_API_KEY": GROQ_API_KEY,
    }
    return await _plan(request, authorization, claims, deliver=True)


@api.post("/api/agent/plan/preview", response_model=LearningPlanResponse)
async def preview_learning_plan(
    request: LearningPlanRequest,
    authorization: str = Header(None),
    claims=verified_claims,
):
    return await _plan(request, authorization, claims, deliver=False)


async def _plan(request, authorization, claims, *, deliver: bool):
    missing_keys = [key for key, value in api_keys.items() if not value]
    return missing_keys


class LearningPlanRequest(BaseModel):
    learning_goal: str | None = Field(
        None,
        description="Optional learning goal (e.g., 'Improve kanji', 'Prepare for JLPT N3')",
        example="Improve kanji recognition and prepare for JLPT N3",
    )


class LearningPlanResponse(BaseModel):
    status: str = Field(default="success")
    data: dict = Field(
        default={},
        description="Complete learning plan including analysis, weaknesses, and recommendations",
    )


@api.get("/")
async def root():
    """Health check endpoint."""
    return {"status": "online", "service": "Learning Plan Generator API"}


@api.get("/api/agent/debug/auth")
async def debug_auth(
    authorization: str = Header(None),
    claims=verified_claims,
):
    """Debug endpoint to check authentication status."""
    clerk_id = claims.get("sub", "unknown")

    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]

    user_id = await run_in_threadpool(get_user_id_from_claims, claims, token)

    return {
        "authenticated": True,
        "clerk_id": clerk_id,
        "user_id": user_id,
        "claims_keys": list(claims.keys()),
    }


@api.post("/api/agent/plan/generate", response_model=LearningPlanResponse)
async def generate_learning_plan(
    request: LearningPlanRequest,
    authorization: str = Header(None),
    claims=verified_claims,
):
    """
    Generate a personalized learning plan based on user's progress and goals.

    This endpoint analyzes the user's learning data from the database and generates
    a comprehensive, personalized learning plan with recommendations for Sorami features.
    """
    missing_keys = check_api_keys()
    if missing_keys:
        raise HTTPException(
            status_code=500,
            detail=f"Missing required API keys: {', '.join(missing_keys)}",
        )

    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]

    user_id = await run_in_threadpool(get_user_id_from_claims, claims, token)
    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Unable to identify user. Please ensure your account is linked.",
        )

    try:
        complete_data = await run_in_threadpool(
            run_learning_plan_generator,
            user_id=user_id,
            learning_goal=request.learning_goal,
            deliver=deliver,
            token=token,
        )

        return LearningPlanResponse(status="success", data=complete_data)
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail="Unable to generate the learning plan."
        ) from exc


@api.post("/api/agent/search/direct")
async def search_direct_legacy(
    authorization: str = Header(None),
    claims=verified_claims,
):
    """
    Legacy endpoint - redirects to learning plan generation.
    This endpoint is deprecated. Use /api/agent/plan/generate instead.
    """
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]

    user_id = await run_in_threadpool(get_user_id_from_claims, claims, token)
    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Unable to identify user. Please ensure you are authenticated.",
        )

    try:
        complete_data = await run_in_threadpool(
            run_learning_plan_generator,
            user_id=user_id,
            learning_goal=None,
            token=token,
        )

        return {"status": "success", "data": complete_data}
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail="Unable to generate the learning plan."
        ) from exc
