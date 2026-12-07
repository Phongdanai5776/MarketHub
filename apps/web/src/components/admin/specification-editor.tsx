"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clientApi } from "@/lib/client-api";

export type SpecificationData = {
  definitions: { id: number; name: string }[];
  values: { attributeId: number; value: string }[];
};

export function SpecificationEditor({ productId, data }: { productId: number; data: SpecificationData }) {
  const [busy, setBusy] = useState(false);
  if (data.definitions.length === 0) return null;
  const current = new Map(data.values.map((value) => [value.attributeId, value.value]));
  return (
    <form className="space-y-3 rounded-xl border bg-white p-5" onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const values = data.definitions
        .map(({ id }) => ({ attributeId: id, value: String(fields.get(String(id)) ?? "").trim() }))
        .filter(({ value }) => value.length > 0);
      setBusy(true);
      try {
        await clientApi(`/api/admin/products/${productId}/specifications`, { method: "PUT", json: { values } });
        toast.success("บันทึกข้อมูลจำเพาะแล้ว");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ");
      } finally {
        setBusy(false);
      }
    }}>
      <h2 className="font-bold">ข้อมูลจำเพาะสินค้า</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {data.definitions.map((definition) => (
          <label key={definition.id}>{definition.name}
            <Input name={String(definition.id)} defaultValue={current.get(definition.id)} maxLength={300} />
          </label>
        ))}
      </div>
      <Button disabled={busy}>บันทึกข้อมูลจำเพาะ</Button>
    </form>
  );
}
