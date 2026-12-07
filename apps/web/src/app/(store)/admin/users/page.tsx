import Link from "next/link";
import { UserActions } from "@/components/admin/user-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAdmin, serverApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: "customer" | "seller" | "admin";
  bannedAt: string | null;
  banReason: string | null;
  createdAt: string;
  orderCount: number;
};
type List = { items: AdminUser[]; total: number; page: number; totalPages: number };

const roleLabel = { customer: "ลูกค้า", seller: "ลูกค้า", admin: "แอดมิน" } as const;

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  if (sp.q) p.set("q", sp.q);
  if (sp.page) p.set("page", sp.page);
  const [{ user: me }, data] = await Promise.all([requireAdmin(), serverApi<List>(`/api/admin/users?${p}`)]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-medium">ผู้ใช้ ({data.total})</h1>
        <form className="flex gap-2">
          <input name="q" defaultValue={sp.q} placeholder="ค้นหาชื่อหรืออีเมล" className="h-9 rounded-md border bg-white px-3 text-sm" />
          <Button variant="outline" type="submit">ค้นหา</Button>
        </form>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3">ผู้ใช้</th><th className="pr-3">สิทธิ์</th><th className="pr-3">คำสั่งซื้อ</th><th className="pr-3">สมัครเมื่อ</th>
              <th className="pr-3">สถานะ</th><th />
            </tr>
          </thead>
          <tbody>
            {data.items.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">ไม่พบผู้ใช้</td></tr>
            )}
            {data.items.map((u) => (
              <tr key={u.id} className={`border-t ${u.bannedAt ? "bg-deal/5" : ""}`}>
                <td className="p-3">
                  <b>{u.name}</b>
                  <span className="block text-xs text-muted-foreground">
                    {u.email}
                    {!u.emailVerified && " · ยังไม่ยืนยันอีเมล"}
                  </span>
                </td>
                <td className="pr-3">
                  <Badge variant={u.role === "admin" ? "default" : "muted"}>{roleLabel[u.role]}</Badge>
                </td>
                <td className="pr-3 tabular-nums">{u.orderCount}</td>
                <td className="whitespace-nowrap pr-3 text-xs">{formatDate(u.createdAt, { dateStyle: "medium" })}</td>
                <td className="max-w-48 pr-3 text-xs">
                  {u.bannedAt ? (
                    <span className="font-bold text-deal">
                      ระงับเมื่อ {formatDate(u.bannedAt, { dateStyle: "short", timeStyle: "short" })}
                      {u.banReason && <span className="block font-normal">{u.banReason}</span>}
                    </span>
                  ) : (
                    <span className="text-success">ใช้งานได้</span>
                  )}
                </td>
                <td className="py-2 pr-3 text-right">
                  <UserActions id={u.id} role={u.role} banned={!!u.bannedAt} self={u.id === me.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.totalPages > 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          {Array.from({ length: data.totalPages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(n) })}`}
              className={`rounded border px-3 py-1 ${n === data.page ? "bg-white font-bold" : ""}`}
            >
              {n}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
