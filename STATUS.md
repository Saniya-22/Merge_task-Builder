# MergeTasks Builder — status

Single place to track **what is in the repo today** and **what is still open** toward the BRD / PDF vision. Update this file when you ship a slice.

---

## Feature matrix (exists vs gap)

| Feature | What exists | Still missing |
| ------- | ----------- | ------------- |
| **Auth / IAM** | JWT, dev headers, DB roles, API/UI enforcement | SSO directories, SCIM, org↔tenant mapping |
| **Contracts** | CRUD + state machine; **read-only template library** (`GET /v1/contract-templates`) + UI picker; `template_key` on create | Full CMS for templates, e-sign provider |
| **Notifications** | Transactional ops email (BullMQ + Resend); **SSE stream** `GET /v1/events/stream` (heartbeat; UI hook on workflow layout) | Marketing/nurture flows, push from worker → SSE |
| **RLS** | App sets session var + SQL scripts + **`create_app_role_for_rls.sql`** helper | Enforced in prod with non-owner DB role + grants |
| **Virtual proofing** | `/proofing` demo page + canvas worker | Imprint configurator, raster→vector/DST product, DAM-linked artwork |
| **Medusa commerce** | Tenant bridge route; **`POST /v1/integrations/medusa/webhooks/order`** stub (optional shared secret) | Storefront, real webhook handling, production hardening |
| **Cloud / IaC** | **Terraform baseline** in `infra/aws/terraform/` — VPC, Aurora PostgreSQL Serverless v2, ElastiCache Redis, EKS + Fargate profiles, SQS (+ DLQs), Step Functions placeholder, Cognito user pool + app client, optional SES domain, private S3 + CloudFront (DAM pattern), Bedrock invoke IAM policy, CloudWatch log groups + X-Ray sampling rule stub. See **`infra/aws/README.md`**. | Remote state + CI apply, multi-env, ALB/Ingress for app services, edge WAF, Secrets Manager wiring, Bedrock model access + app integration on cluster |

**PII (AI service):** lightweight `pii.py` toggle exists; Presidio-level governance / quotas / tracing — not implemented.

---

## Built (working in codebase)

### Core platform

- [x] **Multi-tenant data model** — `Tenant`; business rows scoped by `tenant_id` (Prisma).
- [x] **API + DB scoping** — `X-Tenant-Slug` on requests; `withTenant()` sets `app.current_tenant_id` for RLS-ready sessions.
- [x] **CI** — GitHub Actions: `npm ci`, `npm run build` (database + api + worker + web), `npm run lint` (web).

### Workflow

- [x] **Proposal lifecycle** — DRAFT → IN_REVIEW → APPROVED / REJECTED → SENT / ARCHIVED.
- [x] **Sequential approvals** — Default 3-step chain (Operations → Legal → Finance); ordered `ProposalApproval` rows and recompute logic.
- [x] **Contracts** — Model + API; statuses DRAFT → PENDING_SIGNATURE → EXECUTED → VOID.

### AI drafting

- [x] **Async jobs** — BullMQ worker; AI draft jobs call Python LangGraph over HTTP when `LANGGRAPH_SERVICE_URL` is set.
- [x] **Persist draft on proposal** — Worker writes `aiDraftSnapshot` / model / timestamp when `proposal_id` is present.
- [x] **LangGraph pipeline** — ingest → retrieve (pgvector + fallback) → draft → human-in-the-loop; Postgres checkpointing in `services/ai-graph`.

### Integrations & commerce

- [x] **Supplier catalog package** — Normalized search shape; stub, HTTP JSON, **ASI**, **SAGE**, **PromoCentral**, **aggregate**; Redis-backed cache on API.
- [x] **Supplier API** — `GET /v1/integrations/suppliers/search` (+ health).
- [x] **Medusa in repo** — `apps/commerce/medusa-backend`; install / dev / build scripts.
- [x] **Tenant ↔ Medusa bridge** — Store route resolves sales channel via `metadata.tenant_slug` (`X-MergeTasks-Tenant-Slug`).
- [x] **Medusa order webhook (stub)** — `POST /v1/integrations/medusa/webhooks/order` (optional `MEDUSA_WEBHOOK_SECRET`).

### Notifications

- [x] **Queued email** — `notify-email` on BullMQ; worker sends via **Resend** when configured.
- [x] **Workflow events** — Submit for review, approval decide, contract executed, AI draft job failure (env-driven recipients).
- [x] **Stable job IDs** — Deduped logical sends via BullMQ `jobId` prefixes.
- [x] **SSE placeholder** — `GET /v1/events/stream?tenant=` — heartbeats + `hello` event; workflow UI subscribes for dev visibility.

### Auth (dev + optional WorkOS)

- [x] **WorkOS JWT** — Bearer token + JWKS verification when env is set; user resolved by email or `sub` → `User` row.
- [x] **Dev headers** — `X-Auth-Email` when `AUTH_DEV_HEADERS=true`.
- [x] **Roles in DB** — `UserRole` (MEMBER, APPROVER, MANAGER, ADMIN).
- [x] **API enforcement** — Authenticated routes; role checks on submit/decide/contract actions; optional per-department email allow-lists via env.
- [x] **Workflow UI** — List/detail/create; client-side permission hints aligned with roles.

### Contracts (templates)

- [x] **Template library (read)** — `GET /v1/contract-templates` returns seeded bodies; proposal detail UI can apply a template and sends `template_key` on create.

### Web

- [x] **Home** — Tenant context, AI draft demo, link to workflow.
- [x] **Workflow UI** — Proposals list, detail, dev auth bar, role display, contract template picker.
- [x] **Proofing demo page** — `/proofing` — canvas + Web Worker experiment (not the full BRD proofing product).

### PII (AI service)

- [x] **Lightweight redaction** — `pii.py` with env toggle before LLM (not enterprise governance).

### RLS (scripts)

- [x] **SQL scripts** — `enable_rls.sql`, `enable_rls_workflow.sql`; **`create_app_role_for_rls.sql`** (notes for a non-owner role).

### Infrastructure (Terraform — AWS native baseline)

- [x] **Root module** — `infra/aws/terraform/` + **`infra/aws/README.md`** (deploy notes, post-apply checklist).
- [x] **Network & data** — VPC (terraform-aws-modules), Aurora Serverless v2 cluster + instance, ElastiCache Redis replication group, DB/cache subnet + security groups.
- [x] **Compute & jobs** — EKS cluster + Fargate profiles (incl. CoreDNS for Fargate), SQS queues with DLQs, Step Functions state machine (Pass placeholder + role).
- [x] **Identity & edge assets** — Cognito user pool + OAuth client; optional SES; S3 bucket + CloudFront OAC for private asset delivery pattern.
- [x] **AI & observability stubs** — IAM policy for Bedrock invoke; CloudWatch log groups for app names; X-Ray sampling rule placeholder.

---

## To-do (not started or backlog)

### Phase 3 — Assets & DAM

- [ ] S3 (or compatible) presigned uploads; metadata in Postgres.
- [ ] Cloudinary or imgproxy — derivatives, CDN URLs, logo pipeline.

*Infra note:* Terraform already defines a **private S3 + CloudFront (OAC)** bucket for a DAM-style delivery pattern (`infra/aws/terraform/s3_cloudfront.tf`); **application upload flows and metadata** are not implemented yet.

### Phase 4 — Payments & enterprise identity

- [ ] Stripe Billing + Connect (or Checkout first).
- [ ] Plaid (if/when bank sync is in scope).
- [ ] WorkOS depth — SSO directories, SCIM, org ↔ tenant RBAC mapping (beyond current JWT + roles).

### Phase 5 — Differentiators

- [ ] Virtual proofing **product** — Canvas + workers + imprint + production conversion path (beyond demo).
- [ ] Client portal — RBAC-scoped, separate IA from distributor app.
- [ ] Contract depth — Editable template CMS, e-sign integration.
- [ ] Advanced AI — Win scoring, churn, mockup assist (quotas + evaluation).

### Phase 6 — Production hardening

- [ ] **IaC operations & edge** — S3/DynamoDB remote state (uncomment/configure in `versions.tf`), multi-env workspaces, ALB or Ingress for Next.js/API/Medusa on EKS, WAF / CDN in front of public endpoints (beyond DAM CloudFront), Secrets Manager for runtime secrets, deploy pipelines (GitHub Actions → ECR/EKS).
- [ ] RLS enforced — Non-owner DB role + applied `enable_rls*.sql` in all envs.
- [ ] Observability — Request-id structured logs in apps, error tracking (e.g. Sentry), APM/metrics/alerts (e.g. Datadog or CloudWatch dashboards/SNS); Terraform only adds baseline log groups + X-Ray sampling stub.

### Optional stretch (commerce)

- [ ] Shared Next.js / Medusa storefront.
- [ ] Order webhooks — persist Medusa payloads to MergeTasks / BullMQ (beyond stub log).

### HR / Dayforce

- [ ] Not in scope for this repo unless explicitly added later.

---

## Phase snapshot (delivery tracks)

| Phase | Theme                         | Status                                       |
| ----- | ----------------------------- | -------------------------------------------- |
| **1** | CI, worker build, async email | Done                                         |
| **2** | Supplier adapters, Medusa bridge | Done — optional storefront/webhooks open   |
| **3** | S3 / DAM, Cloudinary          | Not started                                  |
| **4** | Stripe, WorkOS depth        | Not started                                  |
| **5** | Proofing product, portal, e-sign, advanced AI | Not started                  |
| **6** | IaC, RLS enforcement, observability | **Partial** — AWS Terraform baseline in repo; prod apply, edge, RLS enforcement, full app observability still open |

For narrative context and the PDF alignment matrix, see **[README.md](README.md)** (Future work + category matrix).
