"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { clientApi } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/client";
import type { Address } from "@/lib/types";
import { AddressForm } from "./address-form";

export function AddressBook({ initial }: { initial: Address[] }) {
  const { t } = useI18n("orders");
  const [list, setList] = useState(initial);
  const [adding, setAdding] = useState(false);

  const remove = async (id: number) => {
    try {
      await clientApi(`/api/addresses/${id}`, { method: "DELETE" });
      setList((l) => l.filter((a) => a.id !== id));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {adding ? (
        <div className="rounded-lg border bg-white p-4 sm:col-span-2">
          <AddressForm
            submitLabel={t("address.save")}
            onSaved={(a) => {
              setList((l) => [a, ...l.map((x) => (a.isDefault ? { ...x, isDefault: false } : x))]);
              setAdding(false);
              toast.success(t("address.saved"));
            }}
          />
        </div>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="flex min-h-56 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-white text-xl font-bold text-muted-foreground"
        >
          <Plus className="size-10" /> {t("address.add")}
        </button>
      )}
      {list.map((a) => (
        <div key={a.id} className="flex min-h-56 flex-col rounded-lg border bg-white text-sm">
          {a.isDefault && <div className="border-b px-4 py-2 text-xs text-muted-foreground">{t("address.default")}</div>}
          <div className="flex-1 p-4">
            <p className="font-bold">{a.fullName}</p>
            <p>{a.line1}</p>
            {a.line2 && <p>{a.line2}</p>}
            <p>{a.district} {a.province} {a.postalCode}</p>
            <p>{t("address.phone", { phone: a.phone })}</p>
          </div>
          <div className="px-4 pb-4">
            <button onClick={() => remove(a.id)} className="link">{t("address.delete")}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
