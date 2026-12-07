import { marketplace } from "@repo/config";
import Link from "next/link";
import { getLocale } from "@/lib/i18n/server";

export default async function HelpPage() {
  const locale = await getLocale();
  const th = locale === "th";
  return (
    <div className="mx-auto my-6 max-w-3xl rounded-xl bg-white p-8">
      <h1 className="text-2xl font-bold">{th ? "ศูนย์ช่วยเหลือ" : "Help Center"}</h1>
      <p className="mt-2">{marketplace.companyName}</p>
      {marketplace.supportEmail && <a className="link" href={`mailto:${marketplace.supportEmail}`}>{marketplace.supportEmail}</a>}
      <ul className="mt-5 space-y-3">
        <li><Link className="link" href="/orders">{th ? "ติดตามพัสดุหรือขอคืนสินค้า" : "Track or return an order"}</Link></li>
        <li><Link className="link" href="/account/addresses">{th ? "จัดการที่อยู่จัดส่ง" : "Manage delivery addresses"}</Link></li>
        <li><Link className="link" href="/forgot-password">{th ? "รีเซ็ตรหัสผ่าน" : "Reset your password"}</Link></li>
      </ul>
    </div>
  );
}
