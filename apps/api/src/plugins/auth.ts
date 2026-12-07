import { db, user } from "@repo/db";
import { eq } from "drizzle-orm";
import { Elysia } from "elysia";
import { auth } from "../auth";

/**
 * Mounts Better Auth's handler (/api/auth/*) and exposes two macros:
 *   { auth: true }  → requires a session, injects `user` and `session`
 *   { admin: true } → requires role === "admin"
 */
/**
 * The session (and its 5-minute cookie cache) can outlive a suspension, so every protected
 * request also checks the account in the database. Suspending deletes sessions as well.
 */
export async function signedIn(headers: Headers) {
  const result = await auth.api.getSession({ headers });
  if (!result) return null;
  const [row] = await db.select({ bannedAt: user.bannedAt }).from(user).where(eq(user.id, result.user.id));
  return row && !row.bannedAt ? result : null;
}

export const authPlugin = new Elysia({ name: "better-auth" })
  .mount(auth.handler)
  .macro({
    auth: {
      async resolve({ status, request: { headers } }) {
        const result = await signedIn(headers);
        if (!result) return status(401, { message: "Unauthorized" });
        return { user: result.user, session: result.session };
      },
    },
    admin: {
      async resolve({ status, request: { headers } }) {
        const result = await signedIn(headers);
        if (!result) return status(401, { message: "Unauthorized" });
        if (result.user.role !== "admin") return status(403, { message: "Forbidden" });
        return { user: result.user, session: result.session };
      },
    },
  });
