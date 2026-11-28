"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function FrontDeskError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("frontDesk.errorPage");
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col items-start gap-4 p-6">
      <p role="alert" className="text-sm text-warning">
        {t("title")}
      </p>
      <Button onClick={reset}>{t("retry")}</Button>
    </main>
  );
}
