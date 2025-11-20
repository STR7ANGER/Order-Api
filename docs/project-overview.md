# Orders API Overview

## What This Service Does
- Manages tenant-scoped orders with draft → confirmed → closed lifecycle.
- Guarantees correctness via idempotency, optimistic locking, transactional outbox, and cursor-based pagination.
- Provides a clean TypeScript + Express + Prisma reference for production-ready patterns.

## Architecture Highlights
- **Runtime:** Node.js 20+, Express routing, centralized async error handling.
- **Database:** PostgreSQL (Docker Compose spins up app and test instances).
- **ORM:** Prisma with generated client bound to the shared connection in `src/lib/prisma.ts`.
- **Modules:**
  - `modules/orders`: controllers, services, pagination helpers.
  - `modules/idempotency`: persists responses for POST replay.
  - `modules/outbox`: enqueues `order.closed` events (payload stored in DB).
- **Middlewares:** `tenant` enforces `X-Tenant-Id` and idempotency headers, `errorHandler` normalizes error payloads.
- **Testing:** Jest + Supertest hitting a dedicated Postgres DB defined by `TEST_DATABASE_URL`.

## Environment & Services
| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | HTTP port | `3000` |
| `DATABASE_URL` | Prisma datasource for app DB | `postgresql://postgres:postgres@localhost:5432/orders_db?schema=public` |
| `TEST_DATABASE_URL` | Datasource for Jest runs | `postgresql://postgres:postgres@localhost:5433/orders_test?schema=public` |

Postgres instances (app + test) live in `docker/docker-compose.yml`. Running `docker compose -f docker/docker-compose.yml up -d` provisions both.

## Local Development Flow
1. **Install dependencies**
   ```
   npm install
   ```
2. **Start databases**
   ```
   docker compose -f docker/docker-compose.yml up -d
   ```
3. **Run migrations**
   ```
   npx prisma migrate dev
   DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate dev
   ```
4. **Generate Prisma client**
   ```
   npx prisma generate
   ```
5. **Run the API**
   ```
   npm run dev
   ```
6. **Execute tests**
   ```
   npm test
   ```
7. **Test Endpoints**
   ```
   cd ./scripts node test-endpoints.js
   ```


## Operational Notes
- Every request must include `X-Tenant-Id`. Without it, the tenant middleware rejects the call.
- `POST /orders` additionally uses `Idempotency-Key`. Responses are cached per tenant/key for 24h.
- `PATCH /orders/:id/confirm` requires an `If-Match` header containing the current numeric order version for optimistic locking.
- Closing an order writes an outbox record; downstream processors can poll the table for new events.
- Listing orders uses keyset pagination (`nextCursor` is a base64 payload representing timestamp + id).

## Error Model
Responses follow `{ "code": string, "message": string }`.
- Validation / header issues → HTTP 400 (`code`: e.g. `bad_request`).
- Conflicts (stale versions, duplicate idempotency) → HTTP 409 with `code: "conflict"`.
- Missing resources → HTTP 404.
- Unexpected failures bubble up as HTTP 500 with `code: "internal_error"`.

## Testing Strategy
- Integration tests under `src/tests` spin up the real HTTP app and connect to the test DB.
- Test bootstrap (`src/tests/setup.ts`) swaps `DATABASE_URL` with `TEST_DATABASE_URL` to keep environments isolated.

## Next Steps / Extension Ideas
- Add Swagger/OpenAPI generation for the documented routes.
- Implement a background worker that consumes the outbox table.
- Introduce metrics instrumentation (e.g., Prometheus) for latency and idempotency hit rates.

