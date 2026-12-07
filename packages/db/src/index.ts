import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "postgres://app:app@localhost:5434/shop";

export const sqlClient = postgres(url, { max: Number(process.env.DB_POOL_SIZE ?? 10) });
export const db = drizzle(sqlClient, { schema, casing: "snake_case" });
export type DB = typeof db;

export { schema };
export * from "./schema";
export { SOLD_STATUSES, syncSoldCount } from "./sold-count";
export * from "./stock";
export * from "./coupons";
export * from "./finance";
export * from "./audit";
export * from "./pricing";
export * from "./cart";
export * from "./order-flow";
export * from "./outbox";
