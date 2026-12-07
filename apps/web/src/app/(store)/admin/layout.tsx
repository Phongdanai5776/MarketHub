import Link from "next/link";
import { requireAdmin } from "@/lib/api";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="mx-auto flex max-w-[1500px] gap-5 p-5">
      <aside className="hidden w-48 shrink-0 flex-col gap-1 text-sm md:flex">
        <h2 className="mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">หลังร้าน</h2>
        <Link href="/admin" className="rounded-md px-3 py-2 hover:bg-white">ภาพรวม</Link>
        <Link href="/admin/products" className="rounded-md px-3 py-2 hover:bg-white">สินค้า</Link>
        <Link href="/admin/products/new" className="rounded-md px-3 py-2 hover:bg-white">+ เพิ่มสินค้า</Link>
        <Link href="/admin/orders" className="rounded-md px-3 py-2 hover:bg-white">คำสั่งซื้อ</Link>
        <Link href="/admin/coupons" className="rounded-md px-3 py-2 hover:bg-white">โค้ดส่วนลด</Link>
        <Link href="/admin/finance" className="rounded-md px-3 py-2 hover:bg-white">การเงิน</Link>
        <Link href="/admin/users" className="rounded-md px-3 py-2 hover:bg-white">ผู้ใช้</Link>
        <Link href="/admin/audit" className="rounded-md px-3 py-2 hover:bg-white">บันทึกการทำงาน</Link>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
