# SquadChoice — Production Deployment & Operations Guide

## 1. Architecture Overview

SquadChoice is a TypeScript npm-workspaces monorepo:

- **`packages/shared`**: Shared domain constants, DTO types, and validation rules compiled before API/Web builds.
- **`apps/api`**: Express 5 HTTP API, Zod validation, `scrypt` password hashing, HttpOnly JWT cookie authentication, rate limiting, and PostgreSQL persistence (`pg`).
- **`apps/web`**: React 19 + Vite static SPA with route-level code splitting.

---

## 2. Database Setup & Migrations

1. Provision PostgreSQL 15+ (managed PostgreSQL or private network database).
2. Create the target database (for example `squadchoice`).
3. Set `DATABASE_URL` in your production environment, and enable TLS verification:
   ```env
   DATABASE_URL=postgresql://<user>:<password>@<host>:5432/squadchoice
   DB_SSL=true
   DB_SSL_REJECT_UNAUTHORIZED=true
   DB_POOL_MIN=2
   DB_POOL_MAX=10
   ```
4. Apply all pending SQL migrations (`001` through `007`):
   ```sh
   npm run build -w @squadchoice/shared
   npm run db:migrate
   ```
   Migrations are tracked in `schema_migrations` and executed transactionally in order:
   - `001_part2_auth_and_groups.sql`
   - `002_part3_squadai_and_voting.sql`
   - `003_part4_squaddine.sql`
   - `004_part5_squadorder.sql`
   - `005_part6_squadpay.sql`
   - `006_part7_integrity_and_links.sql`
   - `007_part7_milestone5_indexes.sql`

---

## 3. Required Production Environment Variables

In `NODE_ENV=production`, startup validation (`apps/api/src/config/env.ts`) **rejects** invalid configuration:

| Variable | Production Requirement |
| --- | --- |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | Unique random secret, minimum 32 characters (e.g., `openssl rand -base64 32`) |
| `DATABASE_URL` | Required non-empty PostgreSQL URI |
| `CORS_ORIGIN` | Explicit comma-separated origin(s), e.g. `https://app.example.com` (`*` and empty rejected) |
| `TRUST_PROXY` | Set to `1` or `true` behind reverse proxies/load balancers so rate limiting and logging see client IPs |
| `LOG_LEVEL` | `combined` (recommended for structured access logs in production) |
| `VITE_API_BASE_URL` | Public HTTPS API URL baked at frontend build time (e.g. `https://app.example.com/api/v1`) |

Optional backend-only provider variables:
- `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_MS`
- `RESTAURANT_PROVIDER` (`demo` or `external-rest`), `RESTAURANT_API_BASE_URL`, `RESTAURANT_API_KEY`, `RESTAURANT_API_TIMEOUT_MS`
- `PAYMENT_PROVIDER=demo`

---

## 4. Build, Test, and Startup Commands

```sh
# Clean install
npm ci

# Full TypeScript typecheck, API/PostgreSQL/E2E & frontend test suites
npm run typecheck
npm test

# Production build (shared + API + code-split frontend SPA)
npm run build

# Apply migrations & start API server
npm run db:migrate
npm start
```

### Frontend Deployment (`apps/web`)
Deploy the built static assets in `apps/web/dist/` to your CDN/static host or NGINX reverse proxy:
- Configure SPA fallback routing (`try_files $uri /index.html` or equivalent) so deep links (`/groups/...`, `/dine`, `/order`, `/pay`) resolve cleanly.
- Serve frontend and API over HTTPS (ideally on the same top-level site origin or configured HTTPS subdomain with `CORS_ORIGIN` matching exact frontend origin) so `HttpOnly; SameSite=Lax; Secure` session cookies function properly.

### Backend Container (`apps/api/Dockerfile`)
```sh
docker build -f apps/api/Dockerfile -t squadchoice-api:latest .
```
Note: Run `npm run db:migrate` against the production database prior to rolling out new containers.

---

## 5. Health Checks, Logging & Security Controls

- **Health Check Endpoint**:
  - `GET /api/v1/health` — returns service metadata and pool status.
  - `GET /api/v1/health?probe=true` — executes `SELECT 1` against PostgreSQL and returns HTTP `503` if the database probe fails.
- **Error Handling & Request Tracing**:
  - Every response carries `meta.requestId` (`X-Request-Id` header propagated).
  - Unexpected 500 errors redact stack traces/internal messages in `NODE_ENV=production`.
- **Rate Limiting**:
  - Sliding/fixed-window in-memory rate limiting protects `/auth/login`, `/auth/register`, `/groups/join`, `/invitations/:code`, and AI generation routes (`/recommendations`, `/shortlist`), returning `429 RATE_LIMIT_EXCEEDED` with `Retry-After` and `RateLimit-*` headers.
- **XSS / URL Hygiene**:
  - All API payloads validated with Zod; external restaurant booking/website URLs are filtered to `http://` or `https://` in both `ExternalRestRestaurantProvider` and `ReservationHandoffCard`.

---

## 6. Demo-Mode Disclosures & Known Limitations

1. **SquadPay Is Simulated Only (`PAYMENT_PROVIDER=demo`)**:
   - No payment gateway (Stripe/Razorpay/etc.) is connected; no real funds are authorized, captured, or refunded. All transactions represent an in-app demo audit ledger.
2. **Default Restaurant Catalog Is Demo Data (`RESTAURANT_PROVIDER=demo`)**:
   - Unless configured with `RESTAURANT_PROVIDER=external-rest` and valid API credentials, SquadDine and SquadOrder use curated simulated venue and menu data clearly labelled as demo data.
3. **SquadAI Fallback Mode**:
   - When `AI_API_KEY` is blank, SquadAI uses the deterministic hard-constraint & fairness-scoring engine cleanly without calling external LLMs.
4. **In-Memory Rate Limiter Scope**:
   - Rate-limit counters are stored per Node.js API process. For multi-instance horizontal scaling behind a load balancer, replace or back `createRateLimiter` with a shared Redis store.
5. **JWT Session Cookie Lifecycle**:
   - Sessions are stateless signed JWTs stored in `HttpOnly` cookies; `POST /auth/logout` clears the browser cookie, though no server-side token blocklist exists before `JWT_EXPIRES_IN` expiration.
