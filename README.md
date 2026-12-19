# SquadChoice

**Good food. Better decisions. Together.**

SquadChoice is a collaborative food-decision platform uniting four modular pillars:

- **SquadDine**: Group restaurant discovery.
- **SquadOrder**: Group online food ordering.
- **SquadAI**: Shared AI decision engine.
- **SquadPay**: Payment orchestration.

## Tech Stack

- **Monorepo**: npm Workspaces (`apps/web`, `apps/api`, `packages/shared`)
- **Frontend (`apps/web`)**: React 19, TypeScript, Vite, React Router v7, Lucide Icons, layered CSS Design System
- **Backend (`apps/api`)**: Node.js, Express 5, TypeScript, Zod, Helmet, CORS, Morgan, `cookie-parser`, `jsonwebtoken`, `pg`
- **Database**: PostgreSQL with SQL migrations (`apps/api/src/db/migrations/`)
- **Shared (`packages/shared`)**: Shared domain constants, DTOs & TypeScript API contracts
- **Testing**: Vitest, Supertest, Testing Library

## Setup Instructions

1. Install dependencies from the repository root:

```sh
npm install
```

2. Create your environment file from `.env.example`:

```sh
cp .env.example .env
```

3. Configure PostgreSQL & run database migrations:

   - Start a local PostgreSQL instance (for example on port `5432` with database `squadchoice`):
     ```sh
     createdb squadchoice
     ```
   - Update `DATABASE_URL` and `JWT_SECRET` in `.env`:
     ```env
     DATABASE_URL=postgresql://postgres:postgres@localhost:5432/squadchoice?schema=public
     ```
   - Apply the SQL migrations (`001` through `007` in `apps/api/src/db/migrations/`):
     ```sh
     npm run db:migrate
     ```
   *(If `DATABASE_URL` is left empty in development, `/api/v1/health` reports `database.state: "unconfigured"` and database-backed routes return `503 DATABASE_NOT_CONFIGURED`. Production mode requires `DATABASE_URL`, a custom 32+ char `JWT_SECRET`, and explicit non-wildcard `CORS_ORIGIN` — see [docs/PRODUCTION_DEPLOYMENT.md](./docs/PRODUCTION_DEPLOYMENT.md).)*

4. Optional SquadAI & SquadDine Provider Configuration (Backend-only):

   - Set `AI_API_KEY` (and optionally `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_MS`) in `.env` to enable OpenAI-compatible AI ranking. Leave `AI_API_KEY` empty to run on the deterministic fairness-aware constraint & scoring fallback engine.
   - Leave `RESTAURANT_PROVIDER=demo` (default) for the clearly labelled demo restaurant catalog, or set `RESTAURANT_PROVIDER=external-rest` with `RESTAURANT_API_BASE_URL` and `RESTAURANT_API_KEY` to connect an external restaurant API through the backend.
   - Leave `PAYMENT_PROVIDER=demo` (default) for SquadPay's clearly labelled simulated checkout and append-only demo payment ledger (no real money is ever charged or transferred).

5. Run both frontend and backend in development mode:

```sh
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:4000/api/v1`

## Useful Scripts

- `npm run db:migrate` — Apply pending PostgreSQL SQL migrations
- `npm run build` — Build shared package, API, and frontend production bundles
- `npm run typecheck` — Typecheck all workspaces
- `npm run test` — Run backend and frontend test suites
