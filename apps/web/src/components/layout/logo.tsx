import Link from "next/link";
import { marketplace } from "@repo/config";
import { cn } from "@/lib/utils";

export function Logo({ className, dark = false }: { className?: string; dark?: boolean }) {
  return (
    <Link
      href="/"
      aria-label={marketplace.name}
      className={cn(
        "flex shrink-0 items-baseline rounded-sm border border-transparent px-2 py-1 text-2xl font-extrabold tracking-tight",
        dark ? "text-foreground" : "text-white hover:border-white",
        className,
      )}
    >
      {marketplace.logo ? <img src={marketplace.logo} alt={marketplace.name} className="h-8 w-auto" /> : marketplace.name}
    </Link>
  );
}
