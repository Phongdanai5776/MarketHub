/** One-off: posts orders paid before the ledger existed. Safe to run again.  bun run src/backfill-ledger.ts */
import { backfillLedger, db, sqlClient } from "./index";

const result = await db.transaction((tx) => backfillLedger(tx));
console.log("ledger backfill", result);
await sqlClient.end();
