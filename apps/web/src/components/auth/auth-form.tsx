"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn, signUp } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/client";

export function AuthForm({ mode }: { mode: "signin" | "register" }) {
  const router = useRouter();
  const { t } = useI18n("account");
  const params = useSearchParams();
  const redirectTo = params.get("redirect")?.startsWith("/") ? params.get("redirect")! : "/";
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email"));
    const password = String(fd.get("password"));
    setError(null);

    start(async () => {
      if (mode === "register" && password !== fd.get("confirm")) {
        setError(t("form.mismatch"));
        return;
      }
      const { error } =
        mode === "signin"
          ? await signIn.email({ email, password })
          : await signUp.email({ email, password, name: String(fd.get("name")), callbackURL: "/account?verified=1" });
      if (error) {
        setError(
          error.code === "INVALID_EMAIL_OR_PASSWORD"
            ? t("error.INVALID_EMAIL_OR_PASSWORD")
            : error.code === "USER_ALREADY_EXISTS" || error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
              ? t("error.USER_ALREADY_EXISTS")
              : (error.message ?? t("error.generic")),
        );
        return;
      }
      if (mode === "register") toast.success(t("register.created"));
      router.push(redirectTo);
      router.refresh();
    });
  };

  return (
    <>
      <div className="rounded-lg border p-6">
        <h1 className="mb-4 text-3xl font-medium">{mode === "signin" ? t("signin.title") : t("register.title")}</h1>
        {error && (
          <div className="mb-4 rounded-md border border-deal bg-deal/5 p-3 text-sm text-deal" role="alert">
            {error}
          </div>
        )}
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          {mode === "register" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">{t("register.name")}</Label>
              <Input id="name" name="name" required autoComplete="name" placeholder={t("register.namePlaceholder")} />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">{t("form.email")}</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="password">{t("form.password")}</Label>
              {mode === "signin" && <Link href="/forgot-password" className="link text-xs">{t("signin.forgot")}</Link>}
            </div>
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              placeholder={mode === "register" ? t("form.minLength") : undefined}
            />
          </div>
          {mode === "register" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirm">{t("register.confirm")}</Label>
              <Input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
            </div>
          )}
          <Button type="submit" variant="cta" disabled={pending} className="mt-1">
            {mode === "signin" ? t("signin.submit") : t("register.submit")}
          </Button>
        </form>
        <p className="mt-4 text-xs">
          {t("legal.pre")} <span className="link">{t("legal.terms")}</span> {t("legal.and")}{" "}
          <span className="link">{t("legal.privacy")}</span>{t("legal.post")}
        </p>
        {mode === "register" && (
          <p className="mt-4 border-t pt-4 text-sm">
            {t("register.haveAccount")}{" "}
            <Link href={`/signin?redirect=${encodeURIComponent(redirectTo)}`} className="link">
              {t("register.signIn")}
            </Link>
          </p>
        )}
      </div>

      {mode === "signin" && (
        <>
          <div className="my-5 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> {t("signin.newCustomer")} <span className="h-px flex-1 bg-border" />
          </div>
          <Button asChild variant="outline" className="w-full rounded-full">
            <Link href={`/register?redirect=${encodeURIComponent(redirectTo)}`}>{t("signin.createAccount")}</Link>
          </Button>
        </>
      )}
    </>
  );
}
