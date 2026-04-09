"""PII masking before text is sent to LLM endpoints using Microsoft Presidio."""

from __future__ import annotations

import os

# Initialize Presidio engines globally to avoid reloading models on every call
try:
    from presidio_analyzer import AnalyzerEngine
    from presidio_anonymizer import AnonymizerEngine
    
    analyzer = AnalyzerEngine()
    anonymizer = AnonymizerEngine()
except ImportError:
    analyzer = None
    anonymizer = None
    print("WARNING: presidio-analyzer/anonymizer not found. PII masking will be a no-op.")

def redact_for_llm(text: str) -> str:
    if not text:
        return text
    if os.environ.get("PII_REDACTION_ENABLED", "true").lower() in (
        "0",
        "false",
        "no",
        "off",
    ):
        return text

    if not analyzer or not anonymizer:
        return text

    # Analyze the text for PII entities
    results = analyzer.analyze(text=text, language='en')
    
    # Anonymize the detected entities
    anonymized_result = anonymizer.anonymize(text=text, analyzer_results=results)
    
    return anonymized_result.text
