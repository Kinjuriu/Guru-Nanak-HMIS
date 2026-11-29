import { getLocale, getTranslations } from "next-intl/server";
import { formatDate } from "@/lib/front-desk/format";

export async function ConsentBanner({ consent, consentAt }: { consent: boolean; consentAt: string | null }) {
  const [t, locale] = await Promise.all([getTranslations("notes.consent"), getLocale()]);
  if (!consent) {
    return (
      <div role="note" className="border border-warning-border bg-warning-bg p-3 text-[13px] text-warning">
        <strong>{t("noTitle")}</strong>
        {t("noBody")}
      </div>
    );
  }
  return (
    <div role="note" className="border border-success bg-[#e9f4ee] p-3 text-[13px] text-[#14532d]">
      <strong>{t("yesTitle")}</strong>
      {consentAt ? t("yesGiven", { date: formatDate(consentAt, locale) }) : t("yesNoDate")}
    </div>
  );
}
