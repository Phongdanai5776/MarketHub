"use client";

import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/client";

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const { t } = useI18n("common");
  return (
    <button
      className={className ?? "link text-sm"}
      onClick={async () => {
        await signOut();
        router.push("/");
        router.refresh();
      }}
    >
      {t("signOut")}
    </button>
  );
}
