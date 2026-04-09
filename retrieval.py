"""Answer-library retrieval: Postgres + pgvector (tenant-scoped), JSON fallback."""

from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any

import psycopg
from langchain_openai import OpenAIEmbeddings
from psycopg.rows import dict_row

from ai_graph import db as dbm


def _library_path() -> Path:
    return Path(__file__).resolve().parent / "data" / "answer_library.json"


@lru_cache(maxsize=1)
def _load_json_entries() -> list[dict[str, Any]]:
    data = json.loads(_library_path().read_text(encoding="utf-8"))
    return list(data.get("entries", []))


@lru_cache(maxsize=1)
def _embeddings_model() -> OpenAIEmbeddings:
    return OpenAIEmbeddings(model="text-embedding-3-small")


@lru_cache(maxsize=1)
def _json_entry_vectors() -> tuple[list[dict[str, Any]], list[list[float]]]:
    entries = _load_json_entries()
    texts = [f"{e.get('title', '')}\n{e.get('body', '')}" for e in entries]
    if not texts:
        return [], []
    vecs = _embeddings_model().embed_documents(texts)
    return entries, vecs


def _cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def _retrieve_pg(query: str, tenant_slug: str, top_k: int) -> list[dict[str, Any]]:
    from pgvector.psycopg import register_vector, Vector

    dsn = dbm.database_url()
    if not dsn:
        return []

    qv = _embeddings_model().embed_query(query[:8000])
    out: list[dict[str, Any]] = []

    with psycopg.connect(dsn, autocommit=True, row_factory=dict_row) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS c FROM ai_answer_library")
            r = cur.fetchone()
            if not r or int(r["c"]) == 0:
                return []

            cur.execute(
                """
                SELECT id, title, body,
                       embedding <=> %s::vector AS dist
                FROM ai_answer_library
                WHERE tenant_slug IS NULL OR tenant_slug = %s
                ORDER BY embedding <=> %s::vector
                LIMIT %s
                """,
                (Vector(qv), tenant_slug, Vector(qv), top_k),
            )
            for row in cur.fetchall():
                out.append(
                    {
                        "id": row["id"],
                        "title": row["title"],
                        "body": row["body"],
                    }
                )
    return out


def _retrieve_json(query: str, top_k: int) -> list[dict[str, Any]]:
    q = (query or "").strip()
    if not q:
        return []
    entries, vecs = _json_entry_vectors()
    if not entries or not vecs:
        return []
    qv = _embeddings_model().embed_query(q[:8000])
    scored: list[tuple[float, dict[str, Any]]] = []
    for ent, vec in zip(entries, vecs):
        scored.append((_cosine(qv, vec), ent))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [e for _, e in scored[:top_k]]


def retrieve_snippets(
    query: str,
    *,
    tenant_slug: str,
    top_k: int = 4,
) -> list[dict[str, Any]]:
    """
    Tenant-scoped pgvector search when DATABASE_URL is set and the table has rows;
    otherwise in-process JSON + embeddings fallback.
    """
    slug = (tenant_slug or "demo").strip() or "demo"
    try:
        if dbm.database_url():
            pg_rows = _retrieve_pg(query, slug, top_k)
            if pg_rows:
                return pg_rows
    except Exception:  # noqa: BLE001 — fall back to JSON
        pass
    return _retrieve_json(query, top_k)


def format_snippets(snippets: list[dict[str, Any]]) -> str:
    parts: list[str] = []
    for s in snippets:
        title = s.get("title", "Untitled")
        body = (s.get("body") or "").strip()
        parts.append(f"### {title}\n{body}")
    return "\n\n---\n\n".join(parts) if parts else "(no retrieved snippets)"
