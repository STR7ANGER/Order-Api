import request from "supertest";
import { app } from "../app";
import { prisma } from "../lib/prisma";

const tenantHeader = { "X-Tenant-Id": "t1" };

const createOrder = (key = `key-${Date.now()}`) =>
  request(app)
    .post("/orders")
    .set(tenantHeader)
    .set("Idempotency-Key", key)
    .send();

describe("Orders API", () => {
  test("creates orders idempotently", async () => {
    const key = "idem-1";
    const first = await createOrder(key);
    expect(first.status).toBe(201);

    const second = await createOrder(key);
    expect(second.status).toBe(201);
    expect(second.body.order.id).toBe(first.body.order.id);
  });

  test("confirms order with optimistic locking", async () => {
    const createResponse = await createOrder("confirm-optimistic");
    const orderId = createResponse.body.order.id as string;

    const confirm = await request(app)
      .patch(`/orders/${orderId}/confirm`)
      .set(tenantHeader)
      .set("If-Match", `"1"`)
      .send({ totalCents: 1200 });

    expect(confirm.status).toBe(200);
    expect(confirm.body.order.status).toBe("confirmed");
    expect(confirm.body.order.totalCents).toBe(1200);

    const staleConfirm = await request(app)
      .patch(`/orders/${orderId}/confirm`)
      .set(tenantHeader)
      .set("If-Match", `"1"`)
      .send({ totalCents: 1300 });

    expect(staleConfirm.status).toBe(409);
    expect(staleConfirm.body.code).toBe("conflict");
  });

  test("closes order and writes outbox event", async () => {
    const createResponse = await createOrder("close-1");
    const orderId = createResponse.body.order.id as string;

    await request(app)
      .patch(`/orders/${orderId}/confirm`)
      .set(tenantHeader)
      .set("If-Match", `"1"`)
      .send({ totalCents: 500 });

    const closeResponse = await request(app)
      .post(`/orders/${orderId}/close`)
      .set(tenantHeader);

    expect(closeResponse.status).toBe(200);
    expect(closeResponse.body.order.status).toBe("closed");

    const outbox = await prisma.outbox.findMany({
      where: { orderId, tenantId: "t1" },
    });

    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.eventType).toBe("order.closed");
  });

  test("lists orders with keyset pagination", async () => {
    for (let i = 0; i < 12; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await createOrder(`list-${i}`);
    }

    const firstPage = await request(app)
      .get("/orders?limit=5")
      .set(tenantHeader);
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.orders).toHaveLength(5);
    expect(firstPage.body.nextCursor).toBeTruthy();

    const secondPage = await request(app)
      .get(
        `/orders?limit=5&cursor=${encodeURIComponent(
          firstPage.body.nextCursor,
        )}`,
      )
      .set(tenantHeader);

    expect(secondPage.status).toBe(200);
    expect(secondPage.body.orders).toHaveLength(5);
    expect(secondPage.body.nextCursor).toBeTruthy();

    const thirdPage = await request(app)
      .get(
        `/orders?limit=5&cursor=${encodeURIComponent(
          secondPage.body.nextCursor,
        )}`,
      )
      .set(tenantHeader);

    expect(thirdPage.status).toBe(200);
    expect(thirdPage.body.orders.length).toBeGreaterThan(0);
  });
});

