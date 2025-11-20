
const crypto = require("node:crypto");
const process = require("node:process");
const { setTimeout: sleep } = require("node:timers/promises");

require("dotenv").config();

const baseUrl =
  process.env.BASE_URL ??
  `http://localhost:${process.env.PORT ? Number(process.env.PORT) : 8080}`;
const tenantId = process.env.SMOKE_TENANT_ID ?? "smoke-test";

const defaultHeaders = {
  "Content-Type": "application/json",
  "X-Tenant-Id": tenantId,
};

const results = [];

const record = async (name, fn) => {
  try {
    const payload = await fn();
    results.push({ name, status: "PASS" });
    return payload;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    results.push({ name, status: "FAIL", message });
    throw error;
  }
};

const requireOk = async (response, label) => {
  if (!response.ok) {
    const text = await response.text().catch(() => "<unavailable>");
    throw new Error(`${label} failed: ${response.status} ${text}`);
  }
  return response.json();
};

(async () => {
  console.log(`Running Orders API smoke tests against ${baseUrl}`);
  let created;

  await record("POST /orders", async () => {
    const idempotencyKey = crypto.randomUUID();
    const res = await fetch(`${baseUrl}/orders`, {
      method: "POST",
      headers: {
        ...defaultHeaders,
        "Idempotency-Key": idempotencyKey,
      },
    });
    const body = await requireOk(res, "create order");
    created = body.order;
    if (!created?.id) {
      throw new Error("create order did not return an order id");
    }
    return body;
  });

  await record("PATCH /orders/:id/confirm", async () => {
    const res = await fetch(`${baseUrl}/orders/${created.id}/confirm`, {
      method: "PATCH",
      headers: {
        ...defaultHeaders,
        "If-Match": String(created.version ?? 1),
      },
      body: JSON.stringify({ totalCents: 1299 }),
    });
    const body = await requireOk(res, "confirm order");
    created = body.order;
    return body;
  });

  await record("POST /orders/:id/close", async () => {
    const res = await fetch(`${baseUrl}/orders/${created.id}/close`, {
      method: "POST",
      headers: defaultHeaders,
    });
    const body = await requireOk(res, "close order");
    created = body.order;
    return body;
  });

  await record("GET /orders", async () => {
    // allow timestamps to update for deterministic pagination
    await sleep(100);
    const res = await fetch(`${baseUrl}/orders?limit=5`, {
      headers: defaultHeaders,
    });
    const body = await requireOk(res, "list orders");
    if (!Array.isArray(body.orders)) {
      throw new Error("list orders did not return an orders array");
    }
    return body;
  });
})()
  .catch((err) => {
    console.error("Smoke tests aborted:", err.message ?? err);
  })
  .finally(() => {
    console.log("\nEndpoint status:");
    for (const result of results) {
      const icon = result.status === "PASS" ? "✅" : "❌";
      console.log(`${icon} ${result.name}${result.message ? ` — ${result.message}` : ""}`);
    }

    const exitCode = results.some((r) => r.status === "FAIL") ? 1 : 0;
    process.exit(exitCode);
  });

