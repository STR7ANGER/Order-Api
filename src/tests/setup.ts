import { prisma } from "../lib/prisma";

beforeEach(async () => {
  await prisma.outbox.deleteMany();
  await prisma.idempotencyKey.deleteMany();
  await prisma.order.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

