"""Startup / shutdown: DB schema, seed, LangGraph Postgres (or memory) checkpointer."""

from __future__ import annotations

import os

_pg_checkpoint_cm = None


def startup() -> dict:
    """Run before serving traffic. Returns small status dict for /health."""
    global _pg_checkpoint_cm

    from ai_graph import db as adb
    from ai_graph import graph as g

    adb.ensure_schema()
    seeded = adb.seed_answer_library_if_empty()
    rows = adb.row_count()  # after seed

    dsn = os.environ.get("DATABASE_URL", "").strip()
    checkpoint = "memory"

    if dsn:
        from langgraph.checkpoint.postgres import PostgresSaver

        _pg_checkpoint_cm = PostgresSaver.from_conn_string(dsn)
        saver = _pg_checkpoint_cm.__enter__()
        saver.setup()
        g.set_checkpointer(saver)
        checkpoint = "postgres"
    else:
        try:
            from langgraph.checkpoint.memory import InMemorySaver as _Mem
        except ImportError:  # pragma: no cover
            from langgraph.checkpoint.memory import MemorySaver as _Mem
        g.set_checkpointer(_Mem())

    return {
        "checkpoint": checkpoint,
        "answer_library_rows": rows,
        "answer_library_seeded_now": seeded,
    }


def shutdown() -> None:
    global _pg_checkpoint_cm
    if _pg_checkpoint_cm is not None:
        _pg_checkpoint_cm.__exit__(None, None, None)
        _pg_checkpoint_cm = None
