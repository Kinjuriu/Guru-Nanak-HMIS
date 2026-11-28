"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { signIn, type SignInState } from "@/lib/auth/actions";
import { cn } from "@/lib/utils";

const inputClass = "h-11 border border-input bg-surface px-3 text-base";

export function LoginForm() {
  const t = useTranslations("login");
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, undefined);
  const errorRef = useRef<HTMLDivElement>(null);
  const error = !pending ? state?.error : undefined;

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  return (
    <form action={action} className="flex flex-col gap-4 border border-border bg-surface p-5">
      {error && (
        <div
          ref={errorRef}
          id="login-error"
          role="alert"
          tabIndex={-1}
          className="border border-warning-border bg-warning-bg px-3 py-2.5 text-sm text-warning"
        >
          {t(`errors.${error}`)}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-[13px] font-medium">
          {t("email")}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "login-error" : undefined}
          className={cn(inputClass)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-[13px] font-medium">
          {t("password")}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "login-error" : undefined}
          className={cn(inputClass)}
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
