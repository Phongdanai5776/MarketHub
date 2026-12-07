import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const thb = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" });
export const formatBaht = (cents: number) => thb.format(cents / 100);

export const formatDate = (d: string | Date, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) =>
  new Intl.DateTimeFormat("th-TH", opts).format(new Date(d));

/** Estimated delivery window shown in the buy box */
export function deliveryEstimate() {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return formatDate(d, { weekday: "long", day: "numeric", month: "long" });
}

export function qs(base: Record<string, string | undefined>, patch: Record<string, string | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...patch })) if (v) p.set(k, v);
  return `?${p.toString()}`;
}
