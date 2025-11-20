import express from "express";
import { errorHandler } from "./middlewares/errorHandler";
import { tenantMiddleware } from "./middlewares/tenant";
import ordersRouter from "./modules/orders/routes";

export const createApp = () => {
  const app = express();

  app.use(express.json());
  app.use(tenantMiddleware);
  app.use("/orders", ordersRouter);
  app.use(errorHandler);

  return app;
};

export const app = createApp();

