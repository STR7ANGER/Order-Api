import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { BadRequestError } from "../../lib/errors";

type Handler<T> = (tx: Prisma.TransactionClient) => Promise<T>;

const isUniqueConstraintError = (
  error: unknown,
): error is { code?: string } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: string }).code === "P2002";

export class IdempotencyService {
  constructor(private readonly client: PrismaClient = prisma) {}

  async run<T>({
    tenantId,
    key,
    handler,
  }: {
    tenantId: string;
    key?: string;
    handler: Handler<T>;
  }): Promise<T> {
    if (!key) {
      throw new BadRequestError("Idempotency-Key header is required", {
        header: "Idempotency-Key",
      });
    }

    const existing = await this.client.idempotencyKey.findUnique({
      where: {
        tenantId_key: {
          tenantId,
          key,
        },
      },
    });

    if (existing) {
      return existing.responseJson as T;
    }

    try {
      return await this.client.$transaction(async (tx: Prisma.TransactionClient) => {
        const response = await handler(tx);

        await tx.idempotencyKey.create({
          data: {
            tenantId,
            key,
            responseJson: response as Prisma.InputJsonValue,
          },
        });

        return response;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const replay = await this.client.idempotencyKey.findUnique({
          where: {
            tenantId_key: {
              tenantId,
              key,
            },
          },
        });

        if (replay) {
          return replay.responseJson as T;
        }
      }

      throw error;
    }
  }
}

