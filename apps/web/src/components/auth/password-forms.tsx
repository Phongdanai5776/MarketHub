"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/client";

function Alert({ tone, children }: { tone: "error" | "ok"; children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className={`mb-4 rounded-md border p-3 text-sm ${tone === "error" ? "border-deal bg-deal/5 text-deal" : "border-success/40 bg-success/5 text-success"}`}
    >
      {children}
    </div>
  );
}

/** Step 1: ask for a reset link by email. The answer is the same whether the email exists or not. */
export function ForgotPasswordForm() {
  const { t } = useI18n("account");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    setError(null);
    start(async () => {
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: `${window.location.origin}/reset-password` });
      if (error) setError(error.message ?? t("error.tryAgain"));
      else setSent(email);
    });
  };

  return (
    <div className="rounded-lg border p-6">
      <h1 className="mb-2 text-3xl font-medium">{t("forgot.title")}</h1>
      {sent ? (
        <Alert tone="ok">
          {t("forgot.sentPre")} <b>{sent}</b>{t("forgot.sentPost")}
        </Alert>
      ) : (
        <>
          <p className="mb-4 text-sm">{t("forgot.desc")}</p>
          {error && <Alert tone="error">{error}</Alert>}
          <form onSubmit={onSubmit} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">{t("form.email")}</Label>
              <Input id="email" name="email" type="email" required autoComplete="email" />
            </div>
            <Button type="submit" variant="cta" disabled={pending}>{t("forgot.submit")}</Button>
          </form>
        </>
      )}
      <p className="mt-4 border-t pt-4 text-sm">
        {t("forgot.remembered")} <Link href="/signin" className="link">{t("forgot.signIn")}</Link>
      </p>
    </div>
  );
}

/** Step 2: the email link lands here with ?token=… (or ?error=INVALID_TOKEN when it expired). */
export function ResetPasswordForm() {
  const { t } = useI18n("account");
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const badLink = !token || params.get("error");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const newPassword = String(fd.get("password"));
    if (newPassword !== fd.get("confirm")) return setError(t("form.mismatch"));
    setError(null);
    start(async () => {
      const { error } = await authClient.resetPassword({ newPassword, token: token! });
      if (error) {
        setError(error.code === "INVALID_TOKEN" ? t("error.INVALID_TOKEN") : (error.message ?? t("error.generic")));
        return;
      }
      toast.success(t("reset.done"));
      router.push("/signin");
    });
  };

  return (
    <div className="rounded-lg border p-6">
      <h1 className="mb-4 text-3xl font-medium">{t("reset.title")}</h1>
      {badLink ? (
        <Alert tone="error">
          {t("reset.badLink")}{" "}
          <Link href="/forgot-password" className="link">{t("reset.requestNew")}</Link>
        </Alert>
      ) : (
        <>
          {error && <Alert tone="error">{error}</Alert>}
          <form onSubmit={onSubmit} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">{t("reset.newPassword")}</Label>
              <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" placeholder={t("form.minLength")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirm">{t("reset.confirm")}</Label>
              <Input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
            </div>
            <Button type="submit" variant="cta" disabled={pending}>{t("reset.submit")}</Button>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">{t("reset.otherDevices")}</p>
        </>
      )}
    </div>
  );
}

/** Signed-in users change their password with the current one. */
export function ChangePasswordForm() {
  const { t } = useI18n("account");
  const [pending, start] = useTransition();
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const newPassword = String(fd.get("new"));
    if (newPassword !== fd.get("confirm")) return void toast.error(t("change.mismatch"));
    start(async () => {
      const { error } = await authClient.changePassword({
        currentPassword: String(fd.get("current")),
        newPassword,
        revokeOtherSessions: true,
      });
      if (error) {
        toast.error(error.code === "INVALID_PASSWORD" ? t("error.INVALID_PASSWORD") : (error.message ?? t("error.generic")));
        return;
      }
      form.reset();
      toast.success(t("change.done"));
    });
  };
  return (
    <form onSubmit={onSubmit} className="flex max-w-sm flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="current">{t("change.current")}</Label>
        <Input id="current" name="current" type="password" required autoComplete="current-password" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="new">{t("change.new")}</Label>
        <Input id="new" name="new" type="password" required minLength={8} autoComplete="new-password" placeholder={t("form.minLength")} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirm">{t("change.confirm")}</Label>
        <Input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
      </div>
      <Button type="submit" variant="cta" disabled={pending} className="self-start">{t("change.submit")}</Button>
    </form>
  );
}

/** Shown until the account's email is verified; checkout is blocked until then. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const { t } = useI18n("account");
  const [pending, start] = useTransition();
  const [sent, setSent] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#fbd8b4] bg-[#fcf5ee] p-4 text-sm">
      <div>
        <p className="font-bold">{t("verify.title")}</p>
        <p>
          {t("verify.sentPre")} <b>{email}</b>{t("verify.sentPost")}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={pending || sent}
        onClick={() =>
          start(async () => {
            const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/account?verified=1" });
            if (error) toast.error(error.message ?? t("verify.sendFailed"));
            else {
              setSent(true);
              toast.success(t("verify.resent"));
            }
          })
        }
      >
        {sent ? t("verify.sent") : t("verify.resend")}
      </Button>
    </div>
  );
}
