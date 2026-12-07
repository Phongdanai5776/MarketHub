import Link from "next/link";
import { type StockReport, variantLabel } from "@/lib/types";
import { formatDate } from "@/lib/utils";

const reasonLabel: Record<StockReport["movements"][number]["reason"], string> = {
  checkout: "ลูกค้าสั่งซื้อ (จองสต็อก)",
  cancel: "ยกเลิกคำสั่งซื้อ (คืนสต็อก)",
  expire: "ไม่ชำระเงินในเวลา (คืนสต็อก)",
  adjust: "แก้ไขสต็อก",
  return: "รับคืนสินค้า (คืนสต็อก)",
};

/**
 * Available = can be sold now · Reserved = held by orders waiting for payment (released after 15 min)
 * · On hand = both together. Plus the latest stock movements.
 */
export function StockPanel({ report, productStock, orderLink }: { report: StockReport; productStock: number; orderLink?: (id: number) => string }) {
  const reservedFor = (variantId: number | null) => report.reserved.filter((r) => r.variantId === variantId).reduce((n, r) => n + r.quantity, 0);
  const totalReserved = report.reserved.reduce((n, r) => n + r.quantity, 0);
  const nameOf = (variantId: number | null) => {
    const v = report.variants.find((x) => x.id === variantId);
    return v ? variantLabel(v) || v.sku : null;
  };
  const rows = report.variants.length
    ? report.variants.map((v) => ({ key: v.id, name: `${variantLabel(v)} · ${v.sku}`, available: v.stock, reserved: reservedFor(v.id), off: v.active === false }))
    : [{ key: 0, name: "สินค้านี้", available: productStock, reserved: totalReserved, off: false }];

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-white p-5 text-sm">
      <div>
        <h2 className="font-bold">สต็อกและประวัติ</h2>
        <p className="text-xs text-muted-foreground">ถูกจอง = อยู่ในคำสั่งซื้อที่รอชำระเงิน ถ้าไม่ชำระภายใน 15 นาที ระบบยกเลิกคำสั่งซื้อและคืนสต็อกให้เอง</p>
      </div>
      <table className="w-full max-w-xl tabular-nums">
        <thead className="text-left text-xs text-muted-foreground">
          <tr><th className="pb-1">รายการ</th><th>พร้อมขาย</th><th>ถูกจอง</th><th>คงคลัง</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={`border-t ${r.off ? "text-muted-foreground" : ""}`}>
              <td className="py-1.5 pr-3">{r.name}{r.off ? " (ปิดขาย)" : ""}</td>
              <td className={r.available === 0 ? "font-bold text-deal" : ""}>{r.available}</td>
              <td>{r.reserved}</td>
              <td>{r.available + r.reserved}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="mt-2 font-bold">ความเคลื่อนไหวล่าสุด</h3>
      {report.movements.length === 0 ? (
        <p className="text-muted-foreground">ยังไม่มีความเคลื่อนไหว</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {report.movements.map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
              <span>
                <b className={m.delta > 0 ? "text-success" : "text-deal"}>{m.delta > 0 ? `+${m.delta}` : m.delta}</b> {reasonLabel[m.reason]}
                {nameOf(m.variantId) && <span className="text-muted-foreground"> · {nameOf(m.variantId)}</span>}
                {m.orderId &&
                  (orderLink ? (
                    <Link href={orderLink(m.orderId)} className="link"> · #{m.orderId}</Link>
                  ) : (
                    <span className="text-muted-foreground"> · #{m.orderId}</span>
                  ))}
              </span>
              <span className="text-xs text-muted-foreground">{formatDate(m.createdAt, { dateStyle: "short", timeStyle: "short" })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
