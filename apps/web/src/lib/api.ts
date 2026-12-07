import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { SessionData } from "./types";

export const API_URL = process.env.API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Server-side fetch to the Elysia API, forwarding the visitor's cookies. */
export async function serverApi<T>(path: string, init?: RequestInit): Promise<T> {
  const h = await headers();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { cookie: h.get("cookie") ?? "", ...init?.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new ApiError(res.status, body?.message ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

/** Same as serverApi but maps 404 → notFound() */
export async function serverApiOr404<T>(path: string): Promise<T> {
  try {
    return await serverApi<T>(path);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) notFound();
    throw e;
  }
}

/** fresh: skip the 5-minute session cookie cache (e.g. to see a just-verified email) */
export async function getSession(opts?: { fresh?: boolean }): Promise<SessionData> {
  try {
    return await serverApi<SessionData>(`/api/auth/get-session${opts?.fresh ? "?disableCookieCache=true" : ""}`);
  } catch {
    return null;
  }
}

export async function requireSession(returnTo: string, opts?: { fresh?: boolean }) {
  const session = await getSession(opts);
  if (!session) redirect(`/signin?redirect=${encodeURIComponent(returnTo)}`);
  return session;
}

export async function requireAdmin() {
  const session = await requireSession("/admin");
  if (session.user.role !== "admin") redirect("/");
  return session;
}

