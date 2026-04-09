"""Extract plain text from PDF bytes (pre-graph step; call from API)."""

from __future__ import annotations

from io import BytesIO

from pypdf import PdfReader


def extract_text_from_pdf(data: bytes, *, max_chars: int = 120_000) -> str:
    if not data or not data.strip():
        return ""
    reader = PdfReader(BytesIO(data))
    parts: list[str] = []
    for page in reader.pages:
        try:
            t = page.extract_text()
        except Exception:  # noqa: BLE001
            t = ""
        if t:
            parts.append(t)
    return "\n\n".join(parts).strip()[:max_chars]
