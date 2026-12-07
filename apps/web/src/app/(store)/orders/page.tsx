import type { Metadata } from "next";
import Link from "next/link";
import { OrderStatusBadge } from "@/components/store/order-status";
import { ProductImage } from "@/components/store/product-card";
import { Button } from "@/components/ui/button";
import { requireSession, serverApi } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";
import type { Order } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("orders");
  return { title: t("orders.title") };
}

export default async function OrdersPage() {
  await requireSession("/orders");
  const [orders, { t, formatBaht, formatDate }] = await Promise.all([serverApi<Order[]>("/api/orders"), getI18n("orders")]);

  return (
    <div className="mx-auto max-w-4xl p-5">
      <nav className="mb-2 text-sm">
        <Link href="/account" className="link">{t("orders.yourAccount")}</Link> › <span className="text-link-hover">{t("orders.breadcrumb")}</span>
      </nav>
      <h1 className="mb-4 text-3xl font-medium">{t("orders.title")}</h1>
      {orders.length === 0 && (
        <div className="rounded-lg bg-white p-8 text-center">
          <p>{t("orders.none")}</p>
          <Link href="/" className="link text-sm">{t("orders.startShopping")}</Link>
        </div>
      )}
      <div className="flex flex-col gap-5">
        {orders.map((o) => (
          <div key={o.id} className="overflow-hidden rounded-lg border bg-white">
            <div className="flex flex-wrap gap-x-10 gap-y-2 bg-[#f0f2f2] px-5 py-3 text-xs text-muted-foreground">
              <div><p>{t("orders.placed")}</p><p className="text-sm text-foreground">{formatDate(o.createdAt, { dateStyle: "long" })}</p></div>
              <div><p>{t("orders.total")}</p><p className="text-sm text-foreground">{formatBaht(o.totalCents)}</p></div>
              <div><p>{t("orders.shipTo")}</p><p className="text-sm text-link">{o.shippingAddress.fullName}</p></div>
              <div className="ml-auto text-right">
                <p>{t("orders.number", { id: String(o.id).padStart(8, "0") })}</p>
                <Link href={`/orders/${o.id}`} className="link text-sm">{t("orders.details")}</Link>
              </div>
            </div>
            <div className="flex flex-col gap-4 p-5">
              <OrderStatusBadge order={o} />
              {o.items.map((i) => (
                <div key={i.id} className="flex items-center gap-4">
                  <div className="size-20 shrink-0 bg-[#f7f7f7] p-1"><ProductImage src={i.imageUrl} alt={i.title} /></div>
                  <div className="flex flex-1 flex-col gap-1 text-sm">
                    <Link href={`/dp/${i.slug}`} className="link line-clamp-2">{i.title}</Link>
                    <span>{formatBaht(i.priceCents)} × {i.quantity}</span>
                  </div>
                  <Button asChild variant="cta" size="sm"><Link href={`/dp/${i.slug}`}>{t("orders.buyAgain")}</Link></Button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
