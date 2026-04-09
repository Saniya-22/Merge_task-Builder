import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv

# Local `uvicorn` runs do not load `.env` automatically; Docker Compose uses `env_file`.
_repo_root = Path(__file__).resolve().parent.parent.parent
load_dotenv(_repo_root / ".env")
load_dotenv(_repo_root / ".env.local")

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field

from ai_graph import lifecycle
from ai_graph.graph import (
    run_proposal_graph,
    run_rfp_pipeline_resume,
    run_rfp_pipeline_start,
)
from ai_graph.pdf_text import extract_text_from_pdf
from ai_graph.pii import redact_for_llm


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.ai_boot = lifecycle.startup()
    yield
    lifecycle.shutdown()


app = FastAPI(title="MergeTasks AI Graph", version="0.3.0", lifespan=lifespan)


class ProposalDraftRequest(BaseModel):
    brief: str = Field(default="", max_length=12000)
    rfp_text: str = Field(default="", max_length=12000)
    tenant_slug: str = Field(default="demo", max_length=128)


class ProposalDraftResponse(BaseModel):
    draft: str
    model: str
    engine: str
    tenant_slug: str


class RfpPipelineRequest(BaseModel):
    brief: str = Field(default="", max_length=12000)
    rfp_text: str = Field(default="", max_length=12000)
    tenant_slug: str = Field(default="demo", max_length=128)
    skip_hitl: bool = Field(
        default=False,
        description="False = pause at human_review until POST .../resume with thread_id.",
    )


class RfpResumeRequest(BaseModel):
    approved: bool = True
    feedback: str = Field(default="", max_length=8000)


@app.get("/health")
def health(request: Request):
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    boot = getattr(request.app.state, "ai_boot", {}) or {}
    return {
        "ok": True,
        "service": "ai-graph",
        "openai_configured": bool(key),
        "database_configured": bool(os.environ.get("DATABASE_URL", "").strip()),
        "checkpoint": boot.get("checkpoint"),
        "answer_library_rows": boot.get("answer_library_rows"),
        "flow": "ingest_rfp → retrieve_answers (pgvector) → draft_candidate → human_review",
    }


@app.post("/v1/extract-pdf")
async def extract_pdf(file: UploadFile = File(...)):
    """
    Pre-graph step: PDF → plain text. Merge the result into `rfp_text` when calling
    `/v1/proposal-draft` or `/v1/rfp-pipeline`.
    """
    name = (file.filename or "").lower()
    if not name.endswith(".pdf"):
        raise HTTPException(status_code=400, detail="file_must_be_pdf")
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="pdf_too_large")
    text = extract_text_from_pdf(data)
    return {"text": text, "chars": len(text)}


@app.post("/v1/proposal-draft", response_model=ProposalDraftResponse)
def proposal_draft(body: ProposalDraftRequest):
    """Worker path: always auto-approves (skip HITL). Optional `rfp_text` for ingest."""
    if not os.environ.get("OPENAI_API_KEY", "").strip():
        raise HTTPException(
            status_code=503,
            detail="OPENAI_API_KEY is not set for the ai-graph service",
        )
    try:
        result = run_proposal_graph(
            brief=redact_for_llm(body.brief),
            tenant_slug=body.tenant_slug.strip() or "demo",
            rfp_text=redact_for_llm(body.rfp_text.strip()),
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(e)) from e
    return ProposalDraftResponse(
        draft=result["draft"],
        model=result["model"],
        engine=result["engine"],
        tenant_slug=result["tenant_slug"],
    )


@app.post("/v1/rfp-pipeline")
def rfp_pipeline(body: RfpPipelineRequest):
    """
    Full RFP pipeline with optional human-in-the-loop.
    Returns `status: completed` or `status: interrupted` + `thread_id` for resume.
    """
    if not os.environ.get("OPENAI_API_KEY", "").strip():
        raise HTTPException(
            status_code=503,
            detail="OPENAI_API_KEY is not set for the ai-graph service",
        )
    if not body.brief.strip() and not body.rfp_text.strip():
        raise HTTPException(
            status_code=400,
            detail="Provide at least one of brief or rfp_text",
        )
    try:
        return run_rfp_pipeline_start(
            brief=redact_for_llm(body.brief),
            tenant_slug=body.tenant_slug.strip() or "demo",
            rfp_text=redact_for_llm(body.rfp_text.strip()),
            skip_hitl=body.skip_hitl,
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.post("/v1/rfp-pipeline/{thread_id}/resume")
def rfp_pipeline_resume(thread_id: str, body: RfpResumeRequest):
    """Resume after interrupt. Body becomes `Command(resume=...)`."""
    if not os.environ.get("OPENAI_API_KEY", "").strip():
        raise HTTPException(
            status_code=503,
            detail="OPENAI_API_KEY is not set for the ai-graph service",
        )
    try:
        return run_rfp_pipeline_resume(
            thread_id=thread_id,
            resume={"approved": body.approved, "feedback": body.feedback},
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(e)) from e
