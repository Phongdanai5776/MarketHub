"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clientApi } from "@/lib/client-api";
import type { Key } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/client";
import type { Address } from "@/lib/types";

const fields: { name: keyof Address; label: Key<"orders">; required?: boolean; pattern?: string; full?: boolean }[] = [
  { name: "fullName", label: "address.fullName", required: true, full: true },
  { name: "phone", label: "address.phoneLabel", required: true, pattern: "[0-9+\\- ]{6,20}" },
  { name: "postalCode", label: "address.postalCode", required: true, pattern: "[0-9]{5}" },
  { name: "line1", label: "address.line1", required: true, full: true },
  { name: "line2", label: "address.line2", full: true },
  { name: "district", label: "address.district", required: true },
  { name: "province", label: "address.province", required: true },
];

export function AddressForm({ onSaved, submitLabel }: { onSaved: (a: Address) => void; submitLabel?: string }) {
  const { t } = useI18n("orders");
  const [pending, start] = useTransition();
  return (
    <form
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        start(async () => {
          try {
            const saved = await clientApi<Address>("/api/addresses", {
              method: "POST",
              json: { ...data, line2: data.line2 || null },
            });
            onSaved(saved);
          } catch (err) {
            toast.error((err as Error).message);
          }
        });
      }}
    >
      {fields.map((f) => (
        <div key={f.name} className={f.full ? "flex flex-col gap-1.5 sm:col-span-2" : "flex flex-col gap-1.5"}>
          <Label htmlFor={f.name}>{t(f.label)}</Label>
          <Input id={f.name} name={f.name} required={f.required} pattern={f.pattern} />
        </div>
      ))}
      <Button type="submit" variant="cta" className="w-fit sm:col-span-2" disabled={pending}>
        {submitLabel ?? t("address.use")}
      </Button>
    </form>
  );
}
