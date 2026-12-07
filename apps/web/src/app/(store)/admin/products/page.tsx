import { marketplace } from "@repo/config";
import Link from "next/link";
import { ProductImage } from "@/components/store/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { serverApi } from "@/lib/api";
import type { Product } from "@/lib/types";
import { formatBaht } from "@/lib/utils";

type List = { items: Product[]; total: number; page: number; totalPages: number };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  if (sp.q) p.set("q", sp.q);
  if (sp.page) p.set("page", sp.page);
  const data = await serverApi<List>(`/api/admin/products?${p}`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-medium">สินค้า ({data.total})</h1>
        <form className="flex gap-2">
          <input name="q" defaultValue={sp.q} placeholder="ค้นหาชื่อสินค้า" className="h-9 rounded-md border bg-white px-3 text-sm" />
          <Button variant="outline" type="submit">ค้นหา</Button>
          <Button asChild variant="cta"><Link href="/admin/products/new">+ เพิ่มสินค้า</Link></Button>
        </form>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3">สินค้า</th><th>ร้าน</th><th>ราคา</th><th>สต็อก</th><th>ขายแล้ว</th><th>สถานะ</th><th />
            </tr>
          </thead>
          <tbody>
            {data.items.map((prod) => (
              <tr key={prod.id} className="border-t">
                <td className="flex items-center gap-3 p-3">
                  <div className="size-12 shrink-0 bg-[#f7f7f7] p-1"><ProductImage src={prod.imageUrl} alt="" /></div>
                  <span className="line-clamp-2 max-w-md">{prod.title}</span>
                </td>
                <td className="pr-3 text-xs">{prod.storeName ?? marketplace.name}</td>
                <td className="tabular-nums">{formatBaht(prod.priceCents)}</td>
                <td className={prod.stock === 0 ? "font-bold text-deal" : ""}>{prod.stock}</td>
                <td>{prod.soldCount}</td>
                <td>
                  <Badge variant={prod.status === "active" ? "success" : "muted"}>{prod.status}</Badge>
                </td>
                <td className="pr-3 text-right">
                  <Link href={`/admin/products/${prod.id}`} className="link">แก้ไข</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.totalPages > 1 && (
        <div className="flex gap-2 text-sm">
          {Array.from({ length: data.totalPages }, (_, i) => i + 1).map((n) => (
            <Link key={n} href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(n) })}`} className={`rounded border px-3 py-1 ${n === data.page ? "bg-white font-bold" : ""}`}>
              {n}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
