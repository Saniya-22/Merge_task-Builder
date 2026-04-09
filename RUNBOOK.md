# MergeTasks Local Runbook

This guide explains how to run the project locally:
- first time setup
- normal daily startup/shutdown
- quick troubleshooting

---

## Prerequisites

- Node.js 20+
- npm 10+
- Docker Desktop running
- OpenAI API key

Optional but useful:
- Python venv (already used in this repo for some local commands)

---

## 1) First-Time Setup (fresh machine / fresh clone)

### Step 1: Install dependencies

```bash
npm install
```

### Step 2: Configure environment

Copy env template and fill required values:

```bash
cp .env.example .env
```

In `.env`, confirm at least:
- `OPENAI_API_KEY` is set (no quotes)
- `DATABASE_URL` points to local postgres (default from template is fine)
- `LANGGRAPH_SERVICE_URL` points to local ai-graph (expected: `http://localhost:8088`)

### Step 3: Start infra services

```bash
docker compose up -d
```

This starts Postgres and ai-graph services needed by API/worker.

### Step 4: Initialize database (migrate + seed)

```bash
npm run db:reset
```

This project script applies Prisma reset/migrations and seed data (includes demo tenant/user).

### Step 5: Verify ai-graph health

```bash
curl -s http://127.0.0.1:8088/health
```

Expect `{"ok": true, ...}`.

### Step 6: Start app stack (web + api + worker)

```bash
npm run dev
```

Open:
- Web: `http://localhost:3000`
- API health: `http://localhost:4000/health`

---

## 2) Daily Run (second time onward)

Use this when dependencies/env are already set.

### Startup

1. Start Docker services:

```bash
docker compose up -d
```

2. Start app stack:

```bash
npm run dev
```

3. Open app:
- `http://localhost:3000`

### Shutdown

In terminal running `npm run dev`: press `Ctrl + C`.

Then stop Docker services:

```bash
docker compose down
```

---

## 3) Demo Flow (quick sanity test)

1. Open home page (`/`) and run "Try an AI draft".
2. Go to Workflow page (`/workflow?tenant=demo`).
3. Set dev approver email to `poc@demo.local` and save.
4. Create a proposal, submit for review, approve steps.
5. Add a contract entry.

If all above works, local stack is healthy.

---

## 4) Common Issues and Fixes

### A) `tenant_not_found`

Seed likely missing.

```bash
npm run db:seed
```

If still broken:

```bash
npm run db:reset
```

### B) ai-graph unhealthy / draft 502

1. Check health:

```bash
curl -s http://127.0.0.1:8088/health
```

2. Rebuild/restart ai-graph:

```bash
docker compose build ai-graph
docker compose up -d ai-graph
```

3. Confirm `.env` uses correct `LANGGRAPH_SERVICE_URL` (`http://localhost:8088`).

### C) `vector type not found in the database`

This is handled by current `ai-graph` startup logic, but if seen after stale containers:

```bash
docker compose build ai-graph
docker compose up -d ai-graph
```

Then re-check `/health`.

### D) Port already in use (3000/4000/8088)

Stop old dev processes and restart cleanly:

```bash
pkill -f "next dev" || true
pkill -f "tsx watch" || true
docker compose down
docker compose up -d
npm run dev
```

---

## 5) Useful Commands (copy/paste)

```bash
# Full fresh local reset
docker compose down
docker compose up -d
npm run db:reset
npm run dev
```

```bash
# Quick health checks
curl -s http://127.0.0.1:8088/health
curl -s http://127.0.0.1:4000/health
```

```bash
# Stop everything
# (Ctrl+C in dev terminal first)
docker compose down
```

