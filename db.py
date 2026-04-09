"""Postgres + pgvector: answer library storage and schema for ai-graph."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import psycopg
from psycopg.rows import dict_row


def database_url() -> str | None:
    u = os.environ.get("DATABASE_URL", "").strip()
    return u or None


def _library_json_path() -> Path:
    return Path(__file__).resolve().parent / "data" / "answer_library.json"


def ensure_schema() -> None:
    """Create extension + answer library table (idempotent)."""
    if not database_url():
        return
    from pgvector.psycopg import register_vector

    with psycopg.connect(database_url(), autocommit=True, row_factory=dict_row) as conn:
        # Extension must exist before register_vector() (fresh DB after prisma reset has no `vector` type).
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS ai_answer_library (
                    id TEXT PRIMARY KEY,
                    tenant_slug TEXT,
                    title TEXT NOT NULL,
                    body TEXT NOT NULL,
                    embedding vector(1536) NOT NULL,
                    source_ref TEXT NOT NULL DEFAULT 'seed'
                )
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS ai_answer_library_tenant_idx
                ON ai_answer_library (tenant_slug)
                """
            )


def seed_answer_library_if_empty() -> int:
    """Embed JSON seed rows into pgvector when table is empty. Returns rows inserted."""
    if not database_url():
        return 0
    if not os.environ.get("OPENAI_API_KEY", "").strip():
        return 0

    from langchain_openai import OpenAIEmbeddings
    from pgvector.psycopg import register_vector, Vector

    data = json.loads(_library_json_path().read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = list(data.get("entries", []))
    if not entries:
        return 0

    with psycopg.connect(database_url(), autocommit=True, row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS c FROM ai_answer_library")
            row = cur.fetchone()
            if row and int(row["c"]) > 0:
                return 0

    emb = OpenAIEmbeddings(model="text-embedding-3-small")
    texts = [f"{e.get('title', '')}\n{e.get('body', '')}" for e in entries]
    vectors = emb.embed_documents(texts)

    with psycopg.connect(database_url(), autocommit=True, row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
        register_vector(conn)
        with conn.cursor() as cur:
            for i, (ent, vec) in enumerate(zip(entries, vectors)):
                eid = str(ent.get("id", "")).strip() or f"seed-{i}"
                title = (ent.get("title") or "Untitled").strip()
                body = (ent.get("body") or "").strip()
                cur.execute(
                    """
                    INSERT INTO ai_answer_library (id, tenant_slug, title, body, embedding, source_ref)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (id) DO NOTHING
                    """,
                    (eid, None, title, body, Vector(vec), "answer_library.json"),
                )
    return len(entries)


def row_count() -> int:
    if not database_url():
        return 0
    with psycopg.connect(database_url(), autocommit=True, row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS c FROM ai_answer_library")
            r = cur.fetchone()
            return int(r["c"]) if r else 0
