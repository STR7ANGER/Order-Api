import type { NextFunction, Request, Response } from "express";
import { BadRequestError } from "../lib/errors";

export const tenantMiddleware = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const tenantHeader = req.header("X-Tenant-Id");

  if (!tenantHeader) {
    throw new BadRequestError("X-Tenant-Id header is required", {
      header: "X-Tenant-Id",
    });
  }

  req.tenantId = tenantHeader;
  const idempotencyKey = req.header("Idempotency-Key") ?? undefined;
  req.idempotencyKey = idempotencyKey;
  next();
};

