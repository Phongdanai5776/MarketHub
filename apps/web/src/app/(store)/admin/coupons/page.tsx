import { CouponForm, CouponToggle } from "@/components/admin/coupon-form";
import { Badge } from "@/components/ui/badge";
import { serverApi } from "@/lib/api";
import type { Coupon } from "@/lib/types";
import { formatBaht, formatDate } from "@/lib/utils";

function describe(c: Coupon) {
  const amount = c.type === "percent" ? `ลด ${c.value}%${c.maxDiscountCents ? ` สูงสุด ${formatBaht(c.maxDiscountCents)}` : ""}` : `ลด ${formatBaht(c.value)}`;
  return c.minSubtotalCents ? `${amount} เมื่อซื้อครบ ${formatBaht(c.minSubtotalCents)}` : amount;
}

function state(c: Coupon) {
  const now = Date.now();
  if (!c.active) return { label: "ปิดอยู่", variant: "muted" as const };
  if (c.endsAt && new Date(c.endsAt).getTime() < now) return { label: "หมดอายุ", variant: "muted" as const };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: "ยังไม่เริ่ม", variant: "outline" as const };
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return { label: "ใช้ครบแล้ว", variant: "muted" as const };
  return { label: "ใช้ได้", variant: "success" as const };
}

export default async function AdminCouponsPage() {
  const coupons = await serverApi<Coupon[]>("/api/admin/coupons");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-medium">โค้ดส่วนลด ({coupons.length})</h1>
      <CouponForm />
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3">โค้ด</th><th className="pr-3">ส่วนลด</th><th className="pr-3">ใช้ไปแล้ว</th><th className="pr-3">ต่อลูกค้า</th>
              <th className="pr-3">ช่วงเวลา</th><th className="pr-3">สถานะ</th><th />
            </tr>
          </thead>
          <tbody>
            {coupons.length === 0 && (
              <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">ยังไม่มีโค้ดส่วนลด</td></tr>
            )}
            {coupons.map((c) => {
              const s = state(c);
              return (
                <tr key={c.id} className="border-t align-top">
                  <td className="p-3">
                    <b className="font-mono">{c.code}</b>
                    {c.description && <p className="text-xs text-muted-foreground">{c.description}</p>}
                  </td>
                  <td className="py-3 pr-3">{describe(c)}</td>
                  <td className="py-3 pr-3 tabular-nums">{c.usedCount}{c.usageLimit != null ? ` / ${c.usageLimit}` : ""}</td>
                  <td className="py-3 pr-3">{c.perUserLimit} ครั้ง</td>
                  <td className="py-3 pr-3 text-xs">
                    {c.startsAt ? formatDate(c.startsAt, { dateStyle: "short", timeStyle: "short" }) : "ทันที"} –{" "}
                    {c.endsAt ? formatDate(c.endsAt, { dateStyle: "short", timeStyle: "short" }) : "ไม่หมดอายุ"}
                  </td>
                  <td className="py-3 pr-3"><Badge variant={s.variant}>{s.label}</Badge></td>
                  <td className="py-3 pr-3 text-right"><CouponToggle id={c.id} active={c.active} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
