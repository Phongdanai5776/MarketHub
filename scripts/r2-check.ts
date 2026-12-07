/**
 * Verifies the object-storage settings in .env (Cloudflare R2 or local RustFS):
 * write → read → public URL → presigned PUT → CORS preflight → cleanup.
 *
 *   bun run r2:check
 */
import { presignUpload, publicUrl, storage } from "../packages/shared/src/storage";

const web = process.env.WEB_URL ?? "http://localhost:3000";
let failed = 0;
const ok = (c: unknown, label: string, extra = "") => {
  console.log(`${c ? "✓" : "✗"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!c) failed++;
};

console.log(`endpoint: ${process.env.R2_ENDPOINT}\nbucket:   ${process.env.R2_BUCKET}\npublic:   ${process.env.R2_PUBLIC_URL}\n`);
const key = `healthcheck/${crypto.randomUUID()}.txt`;

try {
  await storage.write(key, "hello r2", { type: "text/plain" });
  ok(true, "write object (API token can write)");
} catch (e) {
  ok(false, "write object", (e as Error).message);
  process.exit(1);
}

ok((await storage.file(key).text()) === "hello r2", "read object back");

const pub = await fetch(publicUrl(key)).catch((e) => e as Error);
ok(pub instanceof Response && pub.ok, "public URL serves object", pub instanceof Response ? `HTTP ${pub.status} ${publicUrl(key)}` : String(pub));

const putKey = `healthcheck/${crypto.randomUUID()}.png`;
const put = await fetch(presignUpload(putKey, "image/png"), { method: "PUT", body: new Uint8Array([137, 80, 78, 71]), headers: { "content-type": "image/png" } });
ok(put.ok, "presigned PUT upload", `HTTP ${put.status}`);

const pre = await fetch(presignUpload(putKey, "image/png"), {
  method: "OPTIONS",
  headers: { origin: web, "access-control-request-method": "PUT", "access-control-request-headers": "content-type" },
});
const allow = pre.headers.get("access-control-allow-origin");
ok(pre.ok && (allow === "*" || allow === web), `CORS preflight from ${web}`, `HTTP ${pre.status}, allow-origin=${allow}`);

await storage.delete(key).catch(() => {});
await storage.delete(putKey).catch(() => {});
console.log(failed ? `\n${failed} check(s) failed` : "\nStorage is ready");
process.exit(failed ? 1 : 0);
