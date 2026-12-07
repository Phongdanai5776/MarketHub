/**
 * Applies the CORS rule browsers need for presigned uploads, using the R2
 * credentials in .env (runs the official aws-cli image via Docker).
 *
 *   bun run r2:cors [extra-origin ...]
 */
const origins = [process.env.WEB_URL ?? "http://localhost:3000", ...process.argv.slice(2)];
const cors = JSON.stringify({
  CORSRules: [{ AllowedOrigins: origins, AllowedMethods: ["GET", "PUT", "HEAD"], AllowedHeaders: ["*"], MaxAgeSeconds: 3600 }],
});

const proc = Bun.spawn(
  [
    "docker", "run", "--rm",
    "-e", "AWS_ACCESS_KEY_ID", "-e", "AWS_SECRET_ACCESS_KEY", "-e", "AWS_DEFAULT_REGION=auto",
    "amazon/aws-cli:latest",
    "--endpoint-url", process.env.R2_ENDPOINT!,
    "s3api", "put-bucket-cors", "--bucket", process.env.R2_BUCKET!, "--cors-configuration", cors,
  ],
  {
    env: { ...process.env, AWS_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY },
    stdout: "inherit",
    stderr: "inherit",
  },
);
const code = await proc.exited;
console.log(code === 0 ? `CORS set for: ${origins.join(", ")}` : "Failed to set CORS (the token may lack Admin Read & Write; set it in the dashboard instead)");
process.exit(code);
