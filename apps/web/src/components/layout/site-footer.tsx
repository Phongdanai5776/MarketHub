import Link from "next/link";
import { marketplace } from "@repo/config";
import type { Key } from "@/lib/i18n/core";
import { getI18n } from "@/lib/i18n/server";
import { BackToTop } from "./back-to-top";

type L = Key<"common">;
const columns: { title: L; links: [L, string][] }[] = [
  { title: "footer.about", links: [["footer.aboutUs", "/help"]] },
  {
    title: "footer.help",
    links: [["footer.yourAccount", "/account"], ["footer.orders", "/orders"], ["footer.returns", "/orders"], ["footer.helpCenter", "/help"]],
  },
];

export async function SiteFooter() {
  const { t } = await getI18n("common");
  return (
    <footer className="mt-8 text-white">
      <BackToTop />
      <div className="bg-nav-2 py-10">
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-8 px-6">
          {columns.map((c) => (
            <div key={c.title} className="flex flex-col gap-2">
              <h4 className="font-bold">{t(c.title)}</h4>
              {c.links.map(([l, href]) => (
                <Link key={l} href={href} className="text-sm text-[#ddd] hover:underline">
                  {t(l)}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-center gap-2 border-t border-nav-3 bg-nav-2 py-6 text-sm">
        <span className="text-xl font-extrabold">
          {marketplace.companyName}
        </span>
      </div>
      <div className="bg-nav py-6 text-center text-xs text-[#ddd]">
        © {new Date().getFullYear()} {marketplace.companyName}
      </div>
    </footer>
  );
}
