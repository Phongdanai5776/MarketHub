"use client";

/** An API error; `data` is the response body (e.g. { code: "PRICE_CHANGED", quote }) */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: { code?: string; [k: string]: unknown } | null,
  ) {
    super(message);
  }
}

/** Browser-side call to the API through the Next.js /api rewrite. */
export async function clientApi<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    credentials: "include",
    headers: json !== undefined ? { "content-type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
  if (res.status === 401) {
    window.location.href = `/signin?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new Error("กรุณาเข้าสู่ระบบ");
  }
  if (!res.ok) throw new ApiError(data?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่", res.status, data as ApiError["data"]);
  return data as T;
}
