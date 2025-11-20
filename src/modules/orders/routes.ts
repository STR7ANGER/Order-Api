import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { OrderController } from "./order.controller";

const router = Router();
const controller = new OrderController();

router.post("/", asyncHandler(controller.create));
router.patch("/:id/confirm", asyncHandler(controller.confirm));
router.post("/:id/close", asyncHandler(controller.close));
router.get("/", asyncHandler(controller.list));

export default router;

