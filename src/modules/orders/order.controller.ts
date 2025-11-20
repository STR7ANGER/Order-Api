import type { Request, Response } from "express";
import { z } from "zod";
import { BadRequestError } from "../../lib/errors";
import { OrderService } from "./order.service";

const confirmBodySchema = z.object({
  totalCents: z.number().int().positive(),
});

const listQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).optional(),
  cursor: z.string().optional(),
});

export class OrderController {
  constructor(private readonly service = new OrderService()) {}

  create = async (req: Request, res: Response) => {
    const tenantId = req.tenantId!;
    const idempotencyKey = req.idempotencyKey;
    const payload = await this.service.createDraft(tenantId, idempotencyKey);
    res.status(201).json(payload);
  };

  confirm = async (req: Request, res: Response) => {
    const tenantId = req.tenantId!;
    const { totalCents } = confirmBodySchema.parse(req.body);
    const version = parseIfMatch(req.header("If-Match"));
    const orderId = ensureOrderId(req.params.id);

    const result = await this.service.confirmOrder({
      orderId,
      tenantId,
      ...(version !== undefined ? { expectedVersion: version } : {}),
      totalCents,
    });

    res.json(result);
  };

  close = async (req: Request, res: Response) => {
    const tenantId = req.tenantId!;
    const orderId = ensureOrderId(req.params.id);
    const result = await this.service.closeOrder(orderId, tenantId);
    res.json(result);
  };

  list = async (req: Request, res: Response) => {
    const tenantId = req.tenantId!;
    const { limit, cursor } = listQuerySchema.parse(req.query);

    const result = await this.service.listOrders({
      tenantId,
      ...(typeof limit === "number" ? { limit } : {}),
      ...(cursor ? { cursor } : {}),
    });

    res.json(result);
  };
}

const parseIfMatch = (value?: string | null) => {
  if (!value) {
    return undefined;
  }

  const sanitized = value.replace(/"/g, "");
  const parsed = Number(sanitized);
  if (Number.isNaN(parsed)) {
    throw new BadRequestError("If-Match must be a numeric version", {
      header: "If-Match",
    });
  }

  return parsed;
};

const ensureOrderId = (id?: string) => {
  if (!id) {
    throw new BadRequestError("Order id is required");
  }

  return id;
};

