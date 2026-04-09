FROM python:3.12-slim

WORKDIR /app

RUN pip install --no-cache-dir --upgrade pip

COPY pyproject.toml ./
COPY ai_graph ./ai_graph

RUN pip install --no-cache-dir .
RUN python -m spacy download en_core_web_lg

ENV PYTHONUNBUFFERED=1

EXPOSE 8000

CMD ["uvicorn", "ai_graph.main:app", "--host", "0.0.0.0", "--port", "8000"]
