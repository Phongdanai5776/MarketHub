import Link from "next/link";
import { serverApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";

type Entry = {
  id: number;
  action: string;
  targetType: string;
  targetId: string;
  detail: Record<string, unknown>;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
  targetEmail: string | null;
};
type List = { items: Entry[]; total: number; page: number; totalPages: number };

/** API route → what happened, in words */
const actionLabel: Record<string, string> = {
  "POST /products": "เพิ่มสินค้า",
  "PATCH /products/:id": "แก้ไขสินค้า",
  "DELETE /products/:id": "ลบสินค้า",
  "POST /products/:id/variants": "เพิ่มตัวเลือกสินค้า",
  "PATCH /products/:id/variants/:variantId": "แก้ไขตัวเลือกสินค้า",
  "DELETE /products/:id/variants/:variantId": "ลบตัวเลือกสินค้า",
  "POST /products/:id/images": "เพิ่มรูปสินค้า",
  "DELETE /products/:id/images/:imageId": "ลบรูปสินค้า",
  "POST /coupons": "สร้างโค้ดส่วนลด",
  "PATCH /coupons/:id": "เปิด/ปิดโค้ดส่วนลด",
  "POST /stores/:id/status": "เปลี่ยนสถานะร้านค้า",
  "POST /stores/:id/payouts": "บันทึกการโอนเงินให้ร้าน",
  "POST /orders/:id/return": "พิจารณาคืนสินค้า",
  "POST /orders/:id/advance": "เลื่อนสถานะคำสั่งซื้อ",
  "PATCH /users/:id/role": "เปลี่ยนสิทธิ์ผู้ใช้",
  "POST /users/:id/ban": "ระงับบัญชี",
  "POST /users/:id/unban": "ยกเลิกการระงับบัญชี",
};

const targetLabel: Record<string, string> = { products: "สินค้า", coupons: "โค้ด", stores: "ร้าน", orders: "คำสั่งซื้อ", users: "ผู้ใช้" };

function target(e: Entry): { text: string; href: string | null } {
  const label = targetLabel[e.targetType] ?? e.targetType;
  if (e.targetType === "users")
    return { text: `${label} ${e.targetEmail ?? ""}`.trim(), href: e.targetEmail ? `/admin/users?q=${encodeURIComponent(e.targetEmail)}` : null };
  const text = `${label} #${e.targetId}`;
  if (e.targetType === "products" && e.action !== "DELETE /products/:id") return { text, href: `/admin/products/${e.targetId}` };
  return { text, href: null };
}

const show = (v: unknown) => (typeof v === "object" && v !== null ? JSON.stringify(v) : String(v));

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const data = await serverApi<List>(`/api/admin/audit${page ? `?page=${page}` : ""}`);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-3xl font-medium">บันทึกการทำงาน ({data.total})</h1>
        <p className="text-sm text-muted-foreground">ทุกการเปลี่ยนแปลงในหลังร้านที่ทำสำเร็จ: ใคร ทำอะไร กับรายการไหน เมื่อไร</p>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr><th className="p-3">เวลา</th><th className="pr-3">ผู้ทำ</th><th className="pr-3">การกระทำ</th><th className="pr-3">รายการ</th><th className="pr-3">รายละเอียด</th></tr>
          </thead>
          <tbody>
            {data.items.length === 0 && (
              <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">ยังไม่มีบันทึก</td></tr>
            )}
            {data.items.map((e) => {
              const t = target(e);
              return (
                <tr key={e.id} className="border-t align-top">
                  <td className="whitespace-nowrap p-3 text-xs">{formatDate(e.createdAt, { dateStyle: "short", timeStyle: "medium" })}</td>
                  <td className="py-3 pr-3">
                    {e.actorName ?? "—"}
                    <span className="block text-xs text-muted-foreground">{e.actorEmail}</span>
                  </td>
                  <td className="py-3 pr-3">{actionLabel[e.action] ?? e.action}</td>
                  <td className="whitespace-nowrap py-3 pr-3">{t.href ? <Link href={t.href} className="link">{t.text}</Link> : t.text}</td>
                  <td className="max-w-md py-3 pr-3 text-xs text-muted-foreground">
                    {Object.entries(e.detail).map(([k, v]) => (
                      <span key={k} className="mr-2 inline-block">
                        <b className="font-medium text-foreground">{k}</b>: {show(v)}
                      </span>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {data.totalPages > 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          {Array.from({ length: Math.min(data.totalPages, 20) }, (_, i) => i + 1).map((n) => (
            <Link key={n} href={`?page=${n}`} className={`rounded border px-3 py-1 ${n === data.page ? "bg-white font-bold" : ""}`}>
              {n}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
