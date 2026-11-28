"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { homeForRole } from "@/lib/auth/roles";
import { DEMO_ROLES, setDemoRole } from "@/lib/demo-role";

export function DemoRoleSwitcher() {
  const t = useTranslations();
  const router = useRouter();
  const [blocked, setBlocked] = useState(false);

  return (
    <section
      aria-labelledby="demo-heading"
      className="flex flex-col gap-3 border border-border bg-surface p-5"
    >
      <h2 id="demo-heading" className="text-lg font-semibold">
        {t("demo.heading")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("demo.note")}</p>
      {blocked && (
        <div
          role="alert"
          className="border border-warning-border bg-warning-bg px-3 py-2.5 text-sm text-warning"
        >
          {t("demo.storageBlocked")}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {DEMO_ROLES.map((role) => (
          <Button
            key={role}
            variant="outline"
            onClick={() => {
              if (setDemoRole(role)) {
                router.push(homeForRole(role));
              } else {
                setBlocked(true);
              }
            }}
          >
            {t("demo.openAs", { role: t(`roles.${role}`) })}
          </Button>
        ))}
      </div>
    </section>
  );
}
