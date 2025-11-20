import type { Order, Prisma, PrismaClient } from "@prisma/client";

export class OutboxService {
  async enqueueOrderClosed(
    tx: Prisma.TransactionClient | PrismaClient,
    order: Order,
  ) {
    await tx.outbox.create({
      data: {
        tenantId: order.tenantId,
        orderId: order.id,
        eventType: "order.closed",
        payload: {
          id: order.id,
          tenantId: order.tenantId,
          totalCents: order.totalCents,
          closedAt: order.updatedAt.toISOString(),
        },
      },
    });
  }
}

