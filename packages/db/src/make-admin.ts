import { eq } from "drizzle-orm";
import { db, sqlClient, user } from "./index";

const email = process.argv[2];
if (!email) {
  console.error("Usage: bun run make-admin <email>");
  process.exit(1);
}
const [updated] = await db.update(user).set({ role: "admin" }).where(eq(user.email, email)).returning();
console.log(updated ? `${email} is now an admin` : `No user found with email ${email}`);
await sqlClient.end();
