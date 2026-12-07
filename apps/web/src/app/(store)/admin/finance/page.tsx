import { marketplace } from "@repo/config";
import { Badge } from "@/components/ui/badge";
import { serverApi } from "@/lib/api";
import { ledgerLabel, paymentLabel, paymentStatusLabel, refundKindLabel, refundStatusLabel } from "@/lib/payment";
import type { AdminFinance } from "@/lib/types";
import { formatBaht, formatDate } from "@/lib/utils";

const when = (d: string) => formatDate(d, { dateStyle: "short", timeStyle: "short" });

export default async function AdminFinancePage() {
  const f = await serverApi<AdminFinance>("/api/admin/finance");
  const cards = [
    { label: "รับชำระแล้ว", value: f.paid.totalCents, hint: `${f.paid.count} รายการ` },
    {
      label: "คืนเงินลูกค้า",
      value: f.refunded.totalCents,
      hint: `${f.refunded.count} รายการ${f.refunded.pendingCents ? ` · กำลังคืน ${formatBaht(f.refunded.pendingCents)}` : ""}`,
    },
    ...(f.storeBalances.length ? [{ label: "ยอดค้างจ่ายจากร้านเดิม", value: f.owedToStoresCents, hint: "ข้อมูลจากคำสั่งซื้อเดิม" }] : []),
  ];
  const platformLines = (["sale", "shipping", "discount", "refund"] as const).map((k) => ({ k, v: f.platform[k] }));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-medium">การเงิน</h1>
      <div className={`grid gap-3 sm:grid-cols-2 ${cards.length === 3 ? "lg:grid-cols-3" : ""}`}>
        {cards.map((c) => (
          <div key={c.label} className="rounded-lg border bg-white p-4">
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="text-2xl font-bold tabular-nums">{formatBaht(c.value)}</p>
            <p className="text-xs text-muted-foreground">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_2fr]">
        <div className="rounded-lg border bg-white p-4 text-sm">
          <h2 className="mb-2 font-bold">บัญชีแพลตฟอร์ม</h2>
          {platformLines.map(({ k, v }) => (
            <div key={k} className="flex justify-between border-t py-1.5 tabular-nums">
              <span>{k === "sale" ? `ยอดขายสินค้าของ ${marketplace.name}` : ledgerLabel[k]}</span>
              <span className={v < 0 ? "text-deal" : ""}>{formatBaht(v)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t py-1.5 font-bold tabular-nums">
            <span>คงเหลือ</span>
            <span>{formatBaht(f.platform.balance)}</span>
          </div>
        </div>

        {f.storeBalances.length > 0 && <div className="overflow-x-auto rounded-lg border bg-white">
          <h2 className="p-4 pb-2 font-bold">ประวัติยอดของร้านเดิม</h2>
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr><th className="p-3">ร้านค้า</th><th className="pr-3">ยอดขาย</th><th className="pr-3">โอนแล้ว</th><th className="pr-3">คงเหลือ</th></tr>
            </thead>
            <tbody>
              {f.storeBalances.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-3">{s.name}</td>
                  <td className="pr-3 tabular-nums">{formatBaht(s.sales)}</td>
                  <td className="pr-3 tabular-nums">{formatBaht(s.paidOut)}</td>
                  <td className="pr-3 font-bold tabular-nums">{formatBaht(s.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="overflow-x-auto rounded-lg border bg-white">
          <h2 className="p-4 pb-2 font-bold">การชำระเงินล่าสุด</h2>
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr><th className="p-3">คำสั่งซื้อ</th><th className="pr-3">ลูกค้า</th><th className="pr-3">ยอด</th><th className="pr-3">สถานะ</th><th className="pr-3">เวลา</th></tr>
            </thead>
            <tbody>
              {f.recentPayments.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="p-3 font-mono">#{p.orderId}<span className="block font-sans text-xs text-muted-foreground">{paymentLabel(p.method)}</span></td>
                  <td className="pr-3">{p.customer}</td>
                  <td className="pr-3 tabular-nums">
                    {formatBaht(p.amountCents)}
                    {p.refundedCents > 0 && <span className="block text-xs text-deal">คืน −{formatBaht(p.refundedCents)}</span>}
                  </td>
                  <td className="pr-3"><Badge variant={p.status === "succeeded" ? "success" : "muted"}>{paymentStatusLabel[p.status]}</Badge></td>
                  <td className="whitespace-nowrap pr-3 text-xs">{when(p.paidAt ?? p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-lg border bg-white">
          <h2 className="p-4 pb-2 font-bold">การคืนเงินล่าสุด</h2>
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr><th className="p-3">คำสั่งซื้อ</th><th className="pr-3">ลูกค้า</th><th className="pr-3">ยอด</th><th className="pr-3">เหตุผล</th><th className="pr-3">สถานะ</th></tr>
            </thead>
            <tbody>
              {f.recentRefunds.length === 0 && (
                <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">ยังไม่มีการคืนเงิน</td></tr>
              )}
              {f.recentRefunds.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3 font-mono">#{r.orderId}</td>
                  <td className="pr-3">{r.customer}</td>
                  <td className="pr-3 tabular-nums">{formatBaht(r.amountCents)}</td>
                  <td className="max-w-48 pr-3 text-xs">{refundKindLabel[r.kind]}{r.reason ? ` · ${r.reason}` : ""}</td>
                  <td className="pr-3">
                    <Badge variant={r.status === "succeeded" ? "success" : "outline"}>{refundStatusLabel[r.status]}</Badge>
                    <span className="block text-xs text-muted-foreground">{when(r.processedAt ?? r.createdAt)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
