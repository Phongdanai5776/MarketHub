import { S3Client } from "bun";

/**
 * Cloudflare R2 (S3-compatible) client using Bun's native S3 implementation.
 * Locally this points at MinIO from docker-compose; in production set
 * R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
 */
export const storage = new S3Client({
  endpoint: process.env.R2_ENDPOINT,
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  bucket: process.env.R2_BUCKET ?? "shop-media",
  region: "auto",
});

const publicBase = () => (process.env.R2_PUBLIC_URL ?? "").replace(/\/+$/, "");

/** Public URL for an object key (R2 custom domain / r2.dev / MinIO bucket). */
export const publicUrl = (key: string) => `${publicBase()}/${key}`;

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Presigned PUT URL so browsers upload straight to R2 without touching the API. */
export function presignUpload(key: string, contentType: string, expiresIn = 600) {
  return storage.presign(key, { method: "PUT", expiresIn, type: contentType });
}
