"use client";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const { locale } = useI18n("common");
  return (
    <div role="alert" className="mx-auto my-10 max-w-lg rounded-xl bg-white p-8 text-center">
      <h2 className="text-lg font-bold">{locale === "th" ? "โหลดหน้านี้ไม่สำเร็จ" : "This page could not be loaded"}</h2>
      <Button className="mt-4" onClick={retry}>{locale === "th" ? "ลองอีกครั้ง" : "Try again"}</Button>
    </div>
  );
}
