# MergeTasks + this Medusa app

This directory is **not** an npm workspace root child (keeps `npm install` at the repo root fast). Install dependencies here:

```bash
# from repository root
npm run install:medusa
# or: cd apps/commerce/medusa-backend && npm install
```

1. **Postgres** — Use database `mergetasks_medusa` (see `docker/20-medusa-database.sql` on **new** Compose volumes, or create manually if your volume already existed before that script was added):

   ```bash
   docker compose exec postgres psql -U mergetasks -d mergetasks -c "CREATE DATABASE mergetasks_medusa;"
   ```

2. **Env** — `cp .env.example .env` and adjust secrets.

3. **Migrations** — from this directory:

   ```bash
   npx medusa db:migrate
   ```

4. **Dev** — from repo root: `npm run dev:medusa` (or `npm run dev` here).

5. **Tenant bridge (dev)** — `GET /store/merge-tasks/tenant-context` with optional header `X-MergeTasks-Tenant-Slug: demo` (Medusa default port **9000**).
