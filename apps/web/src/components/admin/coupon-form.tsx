"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clientApi } from "@/lib/client-api";

const cents = (v: FormDataEntryValue | null) => (v && String(v).trim() ? Math.round(Number(v) * 100) : null);
const int = (v: FormDataEntryValue | null) => (v && String(v).trim() ? Math.round(Number(v)) : null);
/** datetime-local value (local time) → ISO string */
const iso = (v: FormDataEntryValue | null) => (v && String(v) ? new Date(String(v)).toISOString() : null);

/** Create a store-wide coupon: percent (with optional cap) or a fixed baht amount. */
export function CouponForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [type, setType] = useState<"percent" | "fixed">("percent");

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const body = {
      code: String(fd.get("code")),
      description: String(fd.get("description") ?? ""),
      type,
      value: type === "percent" ? Number(fd.get("value")) : cents(fd.get("value")) ?? 0,
      minSubtotalCents: cents(fd.get("min")) ?? 0,
      maxDiscountCents: type === "percent" ? cents(fd.get("max")) : null,
      usageLimit: int(fd.get("usageLimit")),
      perUserLimit: int(fd.get("perUserLimit")) ?? 1,
      startsAt: iso(fd.get("startsAt")),
      endsAt: iso(fd.get("endsAt")),
      featured: fd.has("featured"),
    };
    start(async () => {
      try {
        await clientApi("/api/admin/coupons", { method: "POST", json: body });
        toast.success(`สร้างโค้ด ${body.code.toUpperCase()} แล้ว`);
        form.reset();
        router.refresh();
      } catch (err) {
        toast.error((err as Error).message);
      }
    });
  };

  const f = (name: string, label: string, el: React.ReactNode, hint?: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      {el}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4 rounded-lg border bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
      <h2 className="font-bold sm:col-span-2 lg:col-span-4">สร้างโค้ดส่วนลด</h2>
      {f("code", "โค้ด", <Input id="code" name="code" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_\-]+" placeholder="เช่น NEWYEAR10" className="uppercase" />, "ตัวอักษรอังกฤษ ตัวเลข - _")}
      {f(
        "type",
        "ประเภท",
        <select id="type" value={type} onChange={(e) => setType(e.target.value as "percent" | "fixed")} className="h-9 rounded-md border border-input bg-white px-2 text-sm">
          <option value="percent">ลดเป็นเปอร์เซ็นต์</option>
          <option value="fixed">ลดเป็นจำนวนเงิน</option>
        </select>,
      )}
      {f(
        "value",
        type === "percent" ? "ลด (%)" : "ลด (บาท)",
        <Input id="value" name="value" type="number" required min={type === "percent" ? 1 : 0.01} max={type === "percent" ? 100 : undefined} step={type === "percent" ? 1 : 0.01} />,
      )}
      {type === "percent"
        ? f("max", "ลดสูงสุด (บาท)", <Input id="max" name="max" type="number" min={0.01} step={0.01} placeholder="ไม่จำกัด" />)
        : <div className="hidden lg:block" />}
      {f("min", "ยอดซื้อขั้นต่ำ (บาท)", <Input id="min" name="min" type="number" min={0} step={0.01} defaultValue={0} />)}
      {f("usageLimit", "ใช้ได้ทั้งหมด (ครั้ง)", <Input id="usageLimit" name="usageLimit" type="number" min={1} placeholder="ไม่จำกัด" />)}
      {f("perUserLimit", "ต่อลูกค้า (ครั้ง)", <Input id="perUserLimit" name="perUserLimit" type="number" min={1} max={100} defaultValue={1} required />)}
      {f("description", "คำอธิบาย", <Input id="description" name="description" maxLength={200} placeholder="แสดงให้ลูกค้าเห็นตอนใช้โค้ด" />)}
      {f("startsAt", "เริ่มใช้ได้", <Input id="startsAt" name="startsAt" type="datetime-local" />, "เว้นว่าง = ใช้ได้ทันที")}
      {f("endsAt", "หมดอายุ", <Input id="endsAt" name="endsAt" type="datetime-local" />, "เว้นว่าง = ไม่หมดอายุ")}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="featured" /> แสดงโค้ดใน Flash Deals บนหน้าแรก
      </label>
      <div className="flex items-end sm:col-span-2">
        <Button type="submit" variant="cta" disabled={pending}>สร้างโค้ด</Button>
      </div>
    </form>
  );
}

export function CouponToggle({ id, active }: { id: number; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            await clientApi(`/api/admin/coupons/${id}`, { method: "PATCH", json: { active: !active } });
            toast.success(active ? "ปิดโค้ดแล้ว" : "เปิดโค้ดแล้ว");
            router.refresh();
          } catch (e) {
            toast.error((e as Error).message);
          }
        })
      }
    >
      {active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
    </Button>
  );
}
