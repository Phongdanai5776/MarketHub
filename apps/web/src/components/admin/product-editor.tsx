"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { DeleteProductButton } from "@/components/admin/delete-product-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { clientApi } from "@/lib/client-api";
import type { Category, Product } from "@/lib/types";

export function ProductEditor({
  categories,
  product,
}: {
  categories: Category[];
  product?: Product;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const hasVariants = !!product?.variants?.some((v) => v.active !== false);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const baht = (k: string) => (fd.get(k) ? Math.round(Number(fd.get(k)) * 100) : null);
    // Products with options take price and stock from the options, so those fields are not sent
    const own = hasVariants ? {} : { priceCents: baht("price") ?? 0, stock: Number(fd.get("stock")) };
    const body = {
      ...own,
      title: String(fd.get("title")),
      brand: String(fd.get("brand")),
      description: String(fd.get("description") ?? ""),
      bullets: String(fd.get("bullets") ?? "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      categoryId: Number(fd.get("categoryId")),
      status: String(fd.get("status")) as Product["status"],
    };
    start(async () => {
      try {
        if (product) {
          await clientApi(`/api/admin/products/${product.id}`, { method: "PATCH", json: body });
          toast.success("บันทึกแล้ว");
          router.refresh();
        } else {
          const created = await clientApi<Product>(`/api/admin/products`, { method: "POST", json: body });
          toast.success("สร้างสินค้าแล้ว — อัปโหลดรูปภาพได้เลย");
          router.push(`/admin/products/${created.id}`);
        }
      } catch (err) {
        toast.error((err as Error).message);
      }
    });
  };

  const field = (name: string, label: string, el: React.ReactNode, full = false) => (
    <div className={`flex flex-col gap-1.5 ${full ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={name}>{label}</Label>
      {el}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-4 rounded-lg border bg-white p-5 sm:grid-cols-2">
      {field("title", "ชื่อสินค้า", <Input id="title" name="title" required minLength={3} defaultValue={product?.title} />, true)}
      {field("brand", "แบรนด์", <Input id="brand" name="brand" required defaultValue={product?.brand} />)}
      {field(
        "categoryId",
        "หมวดหมู่",
        <select id="categoryId" name="categoryId" defaultValue={product?.categoryId} className="h-9 rounded-md border border-input bg-white px-2 text-sm">
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>,
      )}
      {field(
        "price",
        hasVariants ? "ราคาขาย (ต่ำสุดของตัวเลือก)" : "ราคาขาย (บาท)",
        <Input id="price" name="price" type="number" step="0.01" min={0} required disabled={hasVariants} defaultValue={product ? product.priceCents / 100 : undefined} />,
      )}
      {field(
        "stock",
        hasVariants ? "สต็อก (รวมทุกตัวเลือก)" : "สต็อก",
        <Input id="stock" name="stock" type="number" min={0} required disabled={hasVariants} defaultValue={product?.stock ?? 0} />,
      )}
      {field(
        "status",
        "สถานะ",
        <select id="status" name="status" defaultValue={product?.status ?? "active"} className="h-9 rounded-md border border-input bg-white px-2 text-sm">
          <option value="active">active — แสดงในร้าน</option>
          <option value="draft">draft — ซ่อน</option>
          <option value="archived">archived — เก็บถาวร</option>
        </select>,
      )}
      {field("bullets", "จุดเด่นสินค้า (บรรทัดละ 1 ข้อ)", <Textarea id="bullets" name="bullets" rows={5} defaultValue={product?.bullets.join("\n")} />, true)}
      {field("description", "รายละเอียดสินค้า", <Textarea id="description" name="description" rows={6} defaultValue={product?.description} />, true)}
      <div className="flex items-center justify-between gap-3 sm:col-span-2">
        <Button type="submit" variant="cta" disabled={pending} className="w-fit">
          {product ? "บันทึกการเปลี่ยนแปลง" : "สร้างสินค้า"}
        </Button>
        {product && <DeleteProductButton productId={product.id} title={product.title} />}
      </div>
    </form>
  );
}
