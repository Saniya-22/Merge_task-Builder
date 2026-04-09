# Medusa backend (Phase 2)

The app is **vendored** under `apps/commerce/medusa-backend` (official starter tarball). It is **not** part of the root npm workspace so `npm install` at the repo root stays fast — use `npm run install:medusa` from the monorepo root.

## 1. Database

- On **new** Docker volumes, `docker/20-medusa-database.sql` creates `mergetasks_medusa` automatically.
- **Existing** volumes: create the DB once:

  ```bash
  docker compose exec postgres psql -U mergetasks -d mergetasks -c "CREATE DATABASE mergetasks_medusa;"
  ```

- Set `DATABASE_URL` in `medusa-backend/.env` to that database (not the Prisma `mergetasks` DB used by MergeTasks).

## 2. Redis

- Medusa expects Redis. Reuse the monorepo Redis on the host: `redis://localhost:6379` (or `redis://redis:6379` from another container on the Compose network).

## 3. Ports

- Default Medusa **9000** (API + admin). MergeTasks API uses **4000** — no conflict.
- If `ai-graph` or another service uses 9000, change Medusa’s port in its env / config.

## 4. CORS

- Allow the Next.js app origin (`http://localhost:3000`) and any storefront origin in `medusa-config.ts` (see Medusa CORS docs).

## 5. Monorepo scripts

From repository root you can add to `package.json`:

```json
"dev:medusa": "npm run dev --prefix apps/commerce/medusa-backend"
```

(Only after the app exists.)

## 6. Optional Docker Compose profile

See root `docker-compose.yml` commented `commerce` profile: build/run Medusa from `apps/commerce/medusa-backend` once that directory exists.

## 7. Tenant-aware roadmap

- Sales channel per tenant, or `metadata.tenant_slug` on carts/orders.
- Server-to-server calls to MergeTasks with `X-Tenant-Slug` + service token (implement when you add auth between services).
