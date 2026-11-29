"use client";

import { useTranslations } from "next-intl";

// Shown while the server transcribes and Claude drafts (about 15 to 30 seconds).
export function DraftingState() {
  const t = useTranslations("notes.drafting");
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-8 text-center">
      <span aria-hidden="true" className="block h-2 w-40 bg-primary motion-safe:animate-pulse" />
      <p className="text-[17px] font-semibold">{t("title")}</p>
      <p className="text-[13px] text-muted-foreground">{t("body")}</p>
    </div>
  );
}
