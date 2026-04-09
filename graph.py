"""
RFP / proposal pipeline (first production flow):

  ingest_rfp → retrieve_answers → draft_candidate → human_review → END

- **Ingest**: normalize RFP text (or brief) and extract structured requirements.
- **Retrieve**: pgvector over `ai_answer_library` (tenant_slug NULL = global) when
  `DATABASE_URL` is set; else JSON file fallback.
- **Draft**: single LLM pass with requirements + retrieved snippets + brief.
- **Human-in-the-loop**: unless `skip_hitl` is True, `interrupt()` pauses for
  `Command(resume={"approved": bool, "feedback": str})` before finalize/refine.
"""

from __future__ import annotations

import os
import uuid
from typing import TypedDict

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from ai_graph.retrieval import format_snippets, retrieve_snippets


class GraphState(TypedDict, total=False):
    brief: str
    tenant_slug: str
    rfp_text: str
    skip_hitl: bool
    normalized_rfp: str
    requirements: str
    retrieval_snippets: str
    candidate_draft: str
    final_draft: str
    human_note: str
    model: str


INGEST_SYSTEM = (
    "You extract procurement-style requirements from an RFP excerpt or distributor brief. "
    "Output markdown: a '## Summary' line (one sentence), then '## Requirements' with "
    "5–10 bullet points. If text is empty, say what is missing. No SKU or price invention."
)

DRAFT_SYSTEM = (
    "You draft a concise promotional-products proposal outline for a B2B distributor. "
    "Use REQUIREMENTS and RETRIEVED SNIPPETS only as guidance; snippets may be irrelevant—ignore if so. "
    "Include: one-line title, 3–6 themed bullets (categories/campaign angles), risks/assumptions, "
    "and a short next-step line. No binding prices, SKUs, or legal terms."
)


def _chat_model() -> str:
    return os.environ.get("OPENAI_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini"


def ingest_rfp(state: GraphState) -> dict:
    raw_rfp = (state.get("rfp_text") or "").strip()
    raw_brief = (state.get("brief") or "").strip()
    source = raw_rfp or raw_brief
    normalized = source[:12000] if source else "(no RFP or brief provided)"
    model_name = _chat_model()
    llm = ChatOpenAI(model=model_name, temperature=0.2, max_tokens=900)
    messages = [
        SystemMessage(content=INGEST_SYSTEM),
        HumanMessage(content=normalized),
    ]
    resp = llm.invoke(messages)
    requirements = (resp.content or "").strip() or "- (extraction empty)"
    return {
        "normalized_rfp": normalized,
        "requirements": requirements,
        "model": model_name,
    }


def retrieve_answers(state: GraphState) -> dict:
    query_parts = [
        state.get("normalized_rfp", "")[:4000],
        state.get("requirements", "")[:2000],
    ]
    query = "\n\n".join(p for p in query_parts if p)
    tenant = (state.get("tenant_slug") or "demo").strip() or "demo"
    snippets = retrieve_snippets(query, tenant_slug=tenant, top_k=4)
    return {"retrieval_snippets": format_snippets(snippets)}


def draft_candidate(state: GraphState) -> dict:
    model_name = _chat_model()
    llm = ChatOpenAI(model=model_name, temperature=0.55, max_tokens=900)
    user_block = (
        f"## Requirements (from ingest)\n{state.get('requirements', '')}\n\n"
        f"## Retrieved answer-library snippets\n{state.get('retrieval_snippets', '')}\n\n"
        f"## Client / distributor brief\n{(state.get('brief') or '').strip() or '(none)'}\n\n"
        f"## Tenant\n{state.get('tenant_slug', 'unknown')}"
    )
    messages = [
        SystemMessage(content=DRAFT_SYSTEM),
        HumanMessage(content=user_block),
    ]
    resp = llm.invoke(messages)
    draft = (resp.content or "").strip() or "(no draft output)"
    return {"candidate_draft": draft, "model": model_name}


def human_review(state: GraphState) -> dict:
    """Auto-approve when skip_hitl; otherwise interrupt for Command(resume=...)."""
    candidate = (state.get("candidate_draft") or "").strip()
    if state.get("skip_hitl"):
        return {
            "final_draft": candidate,
            "human_note": "auto_approved (skip_hitl)",
        }

    payload = {
        "phase": "human_review",
        "message": "Review the candidate draft. Resume with approved + optional feedback.",
        "candidate_draft": candidate,
        "requirements_preview": (state.get("requirements") or "")[:2000],
    }
    decision = interrupt(payload)
    if not isinstance(decision, dict):
        decision = {"approved": bool(decision), "feedback": ""}

    approved = decision.get("approved", True)
    feedback = (decision.get("feedback") or "").strip()
    model_name = _chat_model()

    if approved and not feedback:
        return {
            "final_draft": candidate,
            "human_note": "approved",
        }

    if not approved and not feedback:
        return {
            "final_draft": candidate,
            "human_note": "rejected_without_feedback (returning candidate unchanged)",
        }

    llm = ChatOpenAI(model=model_name, temperature=0.4, max_tokens=900)
    refine = (
        "Revise the candidate proposal outline using human feedback. "
        "Keep the same structure (title, bullets, risks, next step). "
        "Do not add SKUs or prices.\n\n"
        f"### Candidate\n{candidate}\n\n### Feedback\n{feedback}"
    )
    resp = llm.invoke(
        [SystemMessage(content=DRAFT_SYSTEM), HumanMessage(content=refine)]
    )
    final = (resp.content or "").strip() or candidate
    return {
        "final_draft": final,
        "human_note": "revised_after_feedback",
    }


def _build_state_graph() -> StateGraph:
    builder = StateGraph(GraphState)
    builder.add_node("ingest_rfp", ingest_rfp)
    builder.add_node("retrieve_answers", retrieve_answers)
    builder.add_node("draft_candidate", draft_candidate)
    builder.add_node("human_review", human_review)
    builder.add_edge(START, "ingest_rfp")
    builder.add_edge("ingest_rfp", "retrieve_answers")
    builder.add_edge("retrieve_answers", "draft_candidate")
    builder.add_edge("draft_candidate", "human_review")
    builder.add_edge("human_review", END)
    return builder


_COMPILED_GRAPH = None


def set_checkpointer(checkpointer) -> None:
    """Called from FastAPI lifespan (Postgres or in-memory)."""
    global _COMPILED_GRAPH
    _COMPILED_GRAPH = _build_state_graph().compile(checkpointer=checkpointer)


def get_compiled_graph():
    if _COMPILED_GRAPH is None:
        try:
            from langgraph.checkpoint.memory import InMemorySaver as _Mem
        except ImportError:  # pragma: no cover
            from langgraph.checkpoint.memory import MemorySaver as _Mem
        set_checkpointer(_Mem())
    return _COMPILED_GRAPH


def _initial_state(
    *,
    brief: str,
    tenant_slug: str,
    rfp_text: str,
    skip_hitl: bool,
) -> GraphState:
    return {
        "brief": brief or "",
        "tenant_slug": tenant_slug or "demo",
        "rfp_text": rfp_text or "",
        "skip_hitl": skip_hitl,
        "normalized_rfp": "",
        "requirements": "",
        "retrieval_snippets": "",
        "candidate_draft": "",
        "final_draft": "",
        "human_note": "",
        "model": "",
    }


def run_proposal_graph(
    *, brief: str, tenant_slug: str, rfp_text: str = ""
) -> dict:
    """Single-shot run (no HITL). Used by /v1/proposal-draft and the Node worker."""
    thread_id = str(uuid.uuid4())
    config = {"configurable": {"thread_id": thread_id}}
    initial = _initial_state(
        brief=brief,
        tenant_slug=tenant_slug,
        rfp_text=rfp_text,
        skip_hitl=True,
    )
    out = get_compiled_graph().invoke(initial, config)
    return _output_from_invoke(out, tenant_slug)


def run_rfp_pipeline_start(
    *,
    brief: str,
    tenant_slug: str,
    rfp_text: str,
    skip_hitl: bool,
) -> dict:
    """
    Start (or continue) pipeline. Returns either completed output or interrupt payload.
    """
    thread_id = str(uuid.uuid4())
    config = {"configurable": {"thread_id": thread_id}}
    initial = _initial_state(
        brief=brief,
        tenant_slug=tenant_slug,
        rfp_text=rfp_text,
        skip_hitl=skip_hitl,
    )
    out = get_compiled_graph().invoke(initial, config)
    result = _invoke_result_dict(out, thread_id, tenant_slug)
    return result


def run_rfp_pipeline_resume(*, thread_id: str, resume: dict) -> dict:
    config = {"configurable": {"thread_id": thread_id}}
    out = get_compiled_graph().invoke(Command(resume=resume), config)
    return _invoke_result_dict(out, thread_id, out.get("tenant_slug"))


def _invoke_result_dict(out: dict, thread_id: str, tenant_slug: str | None) -> dict:
    if "__interrupt__" in out and out["__interrupt__"]:
        intr = out["__interrupt__"][0]
        payload = getattr(intr, "value", intr)
        return {
            "status": "interrupted",
            "thread_id": thread_id,
            "tenant_slug": tenant_slug or out.get("tenant_slug"),
            "interrupt": payload,
            "engine": "langgraph",
        }
    slug = tenant_slug or out.get("tenant_slug") or "demo"
    base = _output_from_invoke(out, slug)
    base["status"] = "completed"
    base["thread_id"] = thread_id
    return base


def _output_from_invoke(out: dict, tenant_slug: str) -> dict:
    return {
        "draft": (out.get("final_draft") or "").strip(),
        "model": (out.get("model") or "").strip(),
        "normalized_rfp": (out.get("normalized_rfp") or "")[:500],
        "requirements": out.get("requirements") or "",
        "retrieval_snippets": out.get("retrieval_snippets") or "",
        "candidate_draft": out.get("candidate_draft") or "",
        "human_note": out.get("human_note") or "",
        "tenant_slug": tenant_slug,
        "engine": "langgraph",
    }
