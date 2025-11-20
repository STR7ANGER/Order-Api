import { BadRequestError } from "../../lib/errors";

export type OrdersCursor = {
  ts: Date;
  id: string;
};

type EncodableCursor = {
  ts: Date;
  id: string;
};

export const encodeCursor = ({ ts, id }: EncodableCursor) =>
  Buffer.from(JSON.stringify({ ts: ts.toISOString(), id })).toString("base64");

export const decodeCursor = (cursor: string): OrdersCursor => {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, "base64").toString("utf-8"),
    ) as { ts: string; id: string };

    if (!parsed?.ts || !parsed?.id) {
      throw new Error("Invalid cursor format");
    }

    return {
      ts: new Date(parsed.ts),
      id: parsed.id,
    };
  } catch {
    throw new BadRequestError("Invalid cursor token");
  }
};

