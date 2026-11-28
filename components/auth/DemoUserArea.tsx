"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { homeForRole } from "@/lib/auth/roles";
import { clearDemoRole } from "@/lib/demo-role";
import { useDemoRole } from "./useDemoRole";

export function DemoUserArea() {
  const t = useTranslations();
  const router = useRouter();
  const { role } = useDemoRole();

  if (!role) return null;

  return (
    <>
      <nav aria-label={t("layout.mainNav")} className="flex gap-5 text-sm">
        <a href={homeForRole(role)} className="font-medium">
          {t("nav.home")}
        </a>
      </nav>
      <span>
        {t("demo.badge")} · {t(`roles.${role}`)}
      </span>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          clearDemoRole();
          router.push("/login");
        }}
      >
        {t("layout.signOut")}
      </Button>
    </>
  );
}
