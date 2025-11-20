# Orders API Endpoints

Base URL: `http://localhost:3000`

Common requirements:
- `X-Tenant-Id` header is mandatory for every request.
- Responses use JSON with `{ order: {...} }` or `{ code, message }` for errors.
- Timestamps are ISO-8601 strings (UTC).

---

## Create Draft Order
- **Method / Path:** `POST /orders`
- **Headers:**
  - `X-Tenant-Id: <tenant>`
  - `Idempotency-Key: <unique-key>` (required for replay-safe writes)
- **Body:** _none_
- **Success (201):**
  ```json
  {
    "order": {
      "id": "9a9b6c7d-...",
      "tenantId": "t1",
      "status": "draft",
      "version": 1,
      "totalCents": null,
      "createdAt": "2025-11-20T08:55:11.123Z",
      "updatedAt": "2025-11-20T08:55:11.123Z"
    }
  }
  ```
- **Behavior:**
  - First request persists a draft order and stores the exact response under the idempotency key.
  - Subsequent requests with the same key return the cached response with 200.
- **Errors:**
  - `400 bad_request` if headers missing.
  - `409 conflict` if another request uses the same key with a different tenant.

---

## Confirm Order
- **Method / Path:** `PATCH /orders/:id/confirm`
- **Headers:**
  - `X-Tenant-Id: <tenant>`
  - `If-Match: "<version>"` (quotes optional; must match current integer version)
- **Body:**
  ```json
  {
    "totalCents": 1299
  }
  ```
  - `totalCents` must be a positive integer.
- **Success (200):**
  ```json
  {
    "order": {
      "id": "9a9b6c7d-...",
      "tenantId": "t1",
      "status": "confirmed",
      "version": 2,
      "totalCents": 1299,
      "createdAt": "2025-11-20T08:55:11.123Z",
      "updatedAt": "2025-11-20T09:02:44.010Z"
    }
  }
  ```
- **Behavior:**
  - Uses optimistic locking: update succeeds only when `version === If-Match`.
  - Increments `version` and sets `totalCents`.
- **Errors:**
  - `400 bad_request` for missing/invalid `If-Match` or body.
  - `404 not_found` if order/tenant combo does not exist.
  - `409 conflict` with message `stale version` when version mismatch occurs.

---

## Close Order
- **Method / Path:** `POST /orders/:id/close`
- **Headers:** `X-Tenant-Id: <tenant>`
- **Body:** _none_
- **Success (200):**
  ```json
  {
    "order": {
      "id": "9a9b6c7d-...",
      "tenantId": "t1",
      "status": "closed",
      "version": 3,
      "totalCents": 1299,
      "createdAt": "2025-11-20T08:55:11.123Z",
      "updatedAt": "2025-11-20T09:05:00.001Z"
    }
  }
  ```
- **Behavior:**
  - Validates that the order is `confirmed` before closing.
  - Enqueues an outbox event (`order.closed`) inside the same transaction.
- **Errors:**
  - `400 invalid_state` if current status is not confirmed.
  - `404 not_found` if order missing.

---

## List Orders (Keyset Pagination)
- **Method / Path:** `GET /orders`
- **Headers:** `X-Tenant-Id: <tenant>`
- **Query Parameters:**
  - `limit` _(optional)_: 1–50 (default 10).
  - `cursor` _(optional)_: Base64 token returned as `nextCursor` from a previous call.
- **Success (200):**
  ```json
  {
    "orders": [
      {
        "id": "9a9b6c7d-...",
        "tenantId": "t1",
        "status": "closed",
        "version": 3,
        "totalCents": 1299,
        "createdAt": "2025-11-20T08:55:11.123Z",
        "updatedAt": "2025-11-20T09:05:00.001Z"
      }
      // ...
    ],
    "nextCursor": "eyJ0cyI6IjIwMjUtMTEtMjBUMDk6MDU6MDAuMDAxWiIsImlkIjoiOWE5YjZjN2QtLi4uIn0="
  }
  ```
- **Behavior:**
  - Orders sorted by `createdAt DESC, id DESC`.
  - `nextCursor` encodes the `createdAt` timestamp and `id` of the last item; pass it back to fetch the next page. When there is no further data, `nextCursor` is `null`.
- **Errors:**
  - `400 bad_request` when limit/cursor fail validation.

---

## Error Payload Examples
```json
{ "code": "bad_request", "message": "If-Match header with order version is required" }

{ "code": "not_found", "message": "Order not found" }

{ "code": "conflict", "message": "stale version" }
```

Use these docs together with `docs/project-overview.md` for setup, testing, and operational guidance.

