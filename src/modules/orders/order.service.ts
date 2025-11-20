import type { Order, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../lib/errors";
import { IdempotencyService } from "../idempotency/idempotency.service";
import { OutboxService } from "../outbox/outbox.service";
import { decodeCursor, encodeCursor } from "./pagination";

const serialize = (order: Order) => ({
  id: order.id,
  tenantId: order.tenantId,
  status: order.status,
  version: order.version,
  totalCents: order.totalCents,
  createdAt: order.createdAt.toISOString(),
  updatedAt: order.updatedAt.toISOString(),
});

export class OrderService {
  private readonly idempotencyService: IdempotencyService;
  private readonly outboxService: OutboxService;

  constructor(private readonly client: PrismaClient = prisma) {
    this.idempotencyService = new IdempotencyService(client);
    this.outboxService = new OutboxService();
  }

  createDraft(tenantId: string, idempotencyKey?: string) {
    return this.idempotencyService.run({
      tenantId,
      ...(idempotencyKey ? { key: idempotencyKey } : {}),
      handler: async (tx: Prisma.TransactionClient) => {
        const order = await tx.order.create({
          data: {
            tenantId,
          },
        });

        return { order: serialize(order) };
      },
    });
  }

  async confirmOrder({
    orderId,
    tenantId,
    expectedVersion,
    totalCents,
  }: {
    orderId: string;
    tenantId: string;
    expectedVersion?: number;
    totalCents: number;
  }) {
    if (expectedVersion === undefined) {
      throw new BadRequestError('If-Match header with order version is required', {
        header: "If-Match",
      });
    }

    const updated = await this.client.$transaction(async (tx: Prisma.TransactionClient) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, tenantId },
      });

      if (!order) {
        throw new NotFoundError("Order not found");
      }

      const writeResult = await tx.order.updateMany({
        where: {
          id: orderId,
          tenantId,
          version: expectedVersion,
        },
        data: {
          status: "confirmed",
          totalCents,
          version: { increment: 1 },
        },
      });

      if (writeResult.count === 0) {
        throw new ConflictError("stale version");
      }

      return tx.order.findUniqueOrThrow({ where: { id: orderId } });
    });

    return { order: serialize(updated) };
  }

  async closeOrder(orderId: string, tenantId: string) {
    const order = await this.client.$transaction(async (tx: Prisma.TransactionClient) => {
      const existing = await tx.order.findFirst({
        where: { id: orderId, tenantId },
      });

      if (!existing) {
        throw new NotFoundError("Order not found");
      }

      if (existing.status !== "confirmed") {
        throw new AppError("Only confirmed orders can be closed", {
          status: 400,
          code: "invalid_state",
        });
      }

      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: "closed",
          version: { increment: 1 },
        },
      });

      await this.outboxService.enqueueOrderClosed(tx, updated);
      return updated;
    });

    return { order: serialize(order) };
  }

  async listOrders({
    tenantId,
    limit = 10,
    cursor,
  }: {
    tenantId: string;
    limit?: number;
    cursor?: string;
  }) {
    const pageSize = limit ?? 10;
    const clampedLimit = Math.min(Math.max(pageSize, 1), 50);
    const parsedCursor = cursor ? decodeCursor(cursor) : undefined;

    const orders = await this.client.order.findMany({
      where: {
        tenantId,
        ...(parsedCursor
          ? {
              OR: [
                {
                  createdAt: { lt: parsedCursor.ts },
                },
                {
                  createdAt: { equals: parsedCursor.ts },
                  id: { lt: parsedCursor.id },
                },
              ],
            }
          : {}),
      },
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
      take: clampedLimit + 1,
    });

    const hasNext = orders.length > clampedLimit;
    const sliced = hasNext ? orders.slice(0, clampedLimit) : orders;
    const nextCursor = hasNext
      ? encodeCursor({
          ts: sliced[sliced.length - 1]!.createdAt,
          id: sliced[sliced.length - 1]!.id,
        })
      : null;

    return {
      orders: sliced.map(serialize),
      nextCursor,
    };
  }
}

