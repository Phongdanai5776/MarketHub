"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clientApi } from "@/lib/client-api";
import type { Variant } from "@/lib/types";

const baht = (cents: number) => String(cents / 100);
const toCents = (v: FormDataEntryValue | null) => Math.round(Number(v) * 100);

/**
 * Options of a product (colour / size) with their own SKU, price and stock.
 * Once a product has active options, its price and stock are taken from them.
 */
/** Same columns for the header, each option row and the add row so they line up. */
const ROW = "grid grid-cols-[1fr_1fr_1.3fr_0.9fr_0.7fr_3.5rem_7rem] items-center gap-2";

export function VariantManager({ productId, variants }: { productId: number; variants: Variant[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const base = `/api/admin/products/${productId}/variants`;

  const run = (fn: () => Promise<unknown>, done: string) =>
    start(async () => {
      try {
        await fn();
        toast.success(done);
        router.refresh();
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  const fields = (fd: FormData) => ({
    color: String(fd.get("color") ?? ""),
    size: String(fd.get("size") ?? ""),
    sku: String(fd.get("sku") ?? ""),
    priceCents: toCents(fd.get("price")),
    stock: Number(fd.get("stock")),
  });

  const cell = "h-8 px-2 text-sm";

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-white p-5">
      <div>
        <h2 className="font-bold">ตัวเลือกสินค้า (สี / ขนาด)</h2>
        <p className="text-xs text-muted-foreground">
          แต่ละตัวเลือกมี SKU ราคา และสต็อกของตัวเอง เมื่อมีตัวเลือกที่เปิดขาย ราคาสินค้าจะเป็นราคาต่ำสุด และสต็อกเป็นผลรวมของทุกตัวเลือก
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th colSpan={7} className="pb-1 font-normal">
                <div className={ROW}>
                  <span>สี</span><span>ขนาด</span><span>SKU</span><span>ราคา (บาท)</span><span>สต็อก</span><span>เปิดขาย</span><span />
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v.id} className="border-t">
                <td colSpan={7} className="py-1.5">
                  <form
                    className={ROW}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      run(() => clientApi(`${base}/${v.id}`, { method: "PATCH", json: { ...fields(fd), active: fd.get("active") === "on" } }), "บันทึกตัวเลือกแล้ว");
                    }}
                  >
                    <Input name="color" defaultValue={v.color ?? ""} className={cell} aria-label="สี" />
                    <Input name="size" defaultValue={v.size ?? ""} className={cell} aria-label="ขนาด" />
                    <Input name="sku" defaultValue={v.sku} required className={`${cell} font-mono uppercase`} aria-label="SKU" />
                    <Input name="price" type="number" step="0.01" min={0} required defaultValue={baht(v.priceCents)} className={cell} aria-label="ราคา" />
                    <Input name="stock" type="number" min={0} required defaultValue={v.stock} className={cell} aria-label="สต็อก" />
                    <input name="active" type="checkbox" defaultChecked={v.active ?? true} className="size-4 accent-[#e77600]" aria-label="เปิดขาย" />
                    <span className="flex gap-1">
                      <Button type="submit" size="sm" variant="outline" disabled={pending}>บันทึก</Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        aria-label="ลบตัวเลือก"
                        onClick={() => {
                          if (!confirm(`ลบตัวเลือก ${v.sku}?`)) return;
                          run(() => clientApi(`${base}/${v.id}`, { method: "DELETE" }), "ลบตัวเลือกแล้ว");
                        }}
                      >
                        <Trash2 className="size-4 text-deal" />
                      </Button>
                    </span>
                  </form>
                </td>
              </tr>
            ))}
            <tr className="border-t">
              <td colSpan={7} className="pt-3">
                <form
                  className={ROW}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const fd = new FormData(form);
                    run(async () => {
                      await clientApi(base, { method: "POST", json: fields(fd) });
                      form.reset();
                    }, "เพิ่มตัวเลือกแล้ว");
                  }}
                >
                  <Input name="color" placeholder="เช่น ดำ" className={cell} aria-label="สีของตัวเลือกใหม่" />
                  <Input name="size" placeholder="เช่น M" className={cell} aria-label="ขนาดของตัวเลือกใหม่" />
                  <Input name="sku" placeholder="เช่น TSHIRT-BLK-M" required className={`${cell} font-mono uppercase`} aria-label="SKU ของตัวเลือกใหม่" />
                  <Input name="price" type="number" step="0.01" min={0} required placeholder="ราคา" className={cell} aria-label="ราคาของตัวเลือกใหม่" />
                  <Input name="stock" type="number" min={0} required placeholder="สต็อก" className={cell} aria-label="สต็อกของตัวเลือกใหม่" />
                  <Button type="submit" size="sm" variant="cta" disabled={pending} className="col-span-2 justify-self-start">+ เพิ่ม</Button>
                </form>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
