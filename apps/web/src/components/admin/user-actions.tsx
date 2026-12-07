"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clientApi } from "@/lib/client-api";

type Props = { id: string; role: "customer" | "seller" | "admin"; banned: boolean; self: boolean };

/** Role toggle and suspend / restore for one account. Your own account cannot be changed here. */
export function UserActions({ id, role, banned, self }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);

  if (self) return <span className="text-xs text-muted-foreground">บัญชีของคุณ</span>;

  const run = (path: string, init: { method: string; json?: unknown }, done: string) =>
    start(async () => {
      try {
        await clientApi(`/api/admin/users/${id}${path}`, init);
        toast.success(done);
        setAsking(false);
        router.refresh();
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  if (asking)
    return (
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
          run("/ban", { method: "POST", json: { reason } }, "ระงับบัญชีแล้ว ผู้ใช้ถูกออกจากระบบทุกอุปกรณ์");
        }}
      >
        <Input name="reason" maxLength={300} placeholder="เหตุผล" className="h-8 w-40" autoFocus aria-label="เหตุผลที่ระงับ" />
        <Button type="submit" size="sm" variant="destructive" disabled={pending}>ยืนยันระงับ</Button>
        <button type="button" className="link text-xs" onClick={() => setAsking(false)}>ยกเลิก</button>
      </form>
    );

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {role === "admin" ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run("/role", { method: "PATCH", json: { role: "customer" } }, "ถอนสิทธิ์แอดมินแล้ว")}>
          ถอนสิทธิ์แอดมิน
        </Button>
      ) : (
        <Button size="sm" variant="outline" disabled={pending || banned} onClick={() => run("/role", { method: "PATCH", json: { role: "admin" } }, "ตั้งเป็นแอดมินแล้ว")}>
          ตั้งเป็นแอดมิน
        </Button>
      )}
      {banned ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run("/unban", { method: "POST" }, "เปิดใช้บัญชีอีกครั้งแล้ว")}>
          ยกเลิกการระงับ
        </Button>
      ) : (
        <Button size="sm" variant="outline" disabled={pending || role === "admin"} onClick={() => setAsking(true)} title={role === "admin" ? "ถอนสิทธิ์แอดมินก่อน" : undefined}>
          ระงับบัญชี
        </Button>
      )}
    </div>
  );
}
