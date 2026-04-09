# Commerce (`@mergetasks/commerce`)

## Medusa backend (in repo)

The **Medusa v2** starter lives in **`medusa-backend/`** (from [medusa-starter-default](https://github.com/medusajs/medusa-starter-default)).

### Quick start

1. **Postgres + Redis** — `docker compose up -d` from repo root (Medusa uses DB `mergetasks_medusa` — see `docker/20-medusa-database.sql`; create DB manually if your volume predates that file — see `medusa-backend/MERGETASKS.md`).

2. **Install Medusa deps** (separate from root workspaces):

   ```bash
   npm run install:medusa
   ```

3. **Configure** — `cp apps/commerce/medusa-backend/.env.example apps/commerce/medusa-backend/.env`

4. **Migrate** — `cd apps/commerce/medusa-backend && npx medusa db:migrate`

5. **Run** — from root: `npm run dev:medusa` → [http://localhost:9000](http://localhost:9000) (admin `/app`).

6. **Tenant handshake** — `curl -H "X-MergeTasks-Tenant-Slug: demo" http://localhost:9000/store/merge-tasks/tenant-context`

More detail: [medusa-backend/MERGETASKS.md](./medusa-backend/MERGETASKS.md), [MEDUSA_SCAFFOLD.md](./MEDUSA_SCAFFOLD.md).

## Supplier search (MergeTasks API)

Catalog search stays on **Fastify** (`GET /v1/integrations/suppliers/search`) — see root `README.md` and `packages/supplier-catalog`.

## Webhooks (next)

Subscribe in Medusa to order events and `fetch` MergeTasks workflow APIs with `X-Tenant-Slug` + service auth.
