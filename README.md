# Orders API

Production-grade example API demonstrating idempotent order creation, optimistic locking, transactional outbox, tenant isolation, and cursor-based pagination using TypeScript, Express, and Prisma.

## Prerequisites
- Node.js 20+
- Docker (for PostgreSQL instances)

## Quickstart

```bash
# Clone or download the repo, then:
cd /Users/adityamaurya/Desktop/Order-API

# 1. Install dependencies
npm install

# 2. Copy environment file and adjust if needed
cp .env.example .env

# 3. Start the Postgres containers (app + test DBs)
docker compose -f docker/docker-compose.yml up -d

# 4. Apply migrations (app DB)
npx prisma migrate dev

# 5. Apply migrations to the test DB
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate dev

# 6. Generate Prisma client
npx prisma generate

# 7. Run the dev server
npm run dev

# 8. Run the test suite (requires test DB running)
npm test
```

## Smoke Test Script
Run a quick end-to-end check (API server must already be running):

```bash
node scripts/test-endpoints.js
```

Optional environment variables:
- `BASE_URL` (default `http://localhost:3000`)
- `SMOKE_TENANT_ID` (default `smoke-test`)

The script prints `PASS`/`FAIL` status for each endpoint it exercises.

The API listens on `http://localhost:3000` by default and enforces the following headers on every request:
- `X-Tenant-Id`
- `Idempotency-Key` for `POST /orders`
- `If-Match` for `PATCH /orders/:id/confirm`

## Key Endpoints
- `POST /orders` – create draft order idempotently
- `PATCH /orders/:id/confirm` – confirm order with optimistic locking
- `POST /orders/:id/close` – close order and emit outbox event
- `GET /orders?limit=10&cursor=...` – list orders with keyset pagination

## Tech Stack
- TypeScript + Express
- Prisma ORM + PostgreSQL
- Jest + Supertest
- Docker Compose (Postgres)

Refer to `build.md` for deeper architectural notes and patterns implemented.

