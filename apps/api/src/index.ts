import { cors } from "@elysiajs/cors";
import { marketplace } from "@repo/config";
import { openapi } from "@elysiajs/openapi";
import { sqlClient } from "@repo/db";
import { Elysia } from "elysia";
import { queues } from "./lib/queues";
import { authPlugin } from "./plugins/auth";
import { adminRoutes } from "./routes/admin";
import { cartRoutes } from "./routes/cart";
import { catalogRoutes } from "./routes/catalog";
import { orderRoutes } from "./routes/orders";

const port = Number(process.env.API_PORT ?? 4000);

export const app = new Elysia()
  .use(
    cors({
      origin: process.env.WEB_URL ?? "http://localhost:3000",
      credentials: true,
      allowedHeaders: ["Content-Type", "Authorization"],
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    }),
  )
  .use(
    openapi({
      path: "/openapi",
      documentation: { info: { title: `${marketplace.name} API`, version: "1.0.0" } },
    }),
  )
  .onError(({ code, error, status }) => {
    if (code === "VALIDATION") return status(422, { message: "Invalid request", detail: error.all });
    if (code === "NOT_FOUND") return status(404, { message: "Not found" });
    console.error(error);
  })
  .get("/api/health", () => ({ ok: true, time: new Date().toISOString() }))
  .use(authPlugin)
  .use(catalogRoutes)
  .use(cartRoutes)
  .use(orderRoutes)
  .use(adminRoutes)
  .listen(port);

console.log(`🛒 API ready at http://localhost:${port}  (docs: /openapi)`);

const shutdown = async () => {
  await app.stop();
  await Promise.all(Object.values(queues).map((q) => q.close()));
  await sqlClient.end();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

export type App = typeof app;
