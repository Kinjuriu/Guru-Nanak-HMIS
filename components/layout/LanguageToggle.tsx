import { getLocale, getTranslations } from "next-intl/server";
import { LOCALES } from "@/i18n/locales";
import { setLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

export async function LanguageToggle() {
  const [current, t] = await Promise.all([getLocale(), getTranslations("layout")]);
  return (
    <form action={setLocale}>
      <div
        role="group"
        aria-label={t("language")}
        className="flex border border-primary"
      >
        {LOCALES.map((locale) => {
          const active = locale === current;
          return (
            <button
              key={locale}
              type="submit"
              name="locale"
              value={locale}
              aria-pressed={active}
              className={cn(
                "min-h-11 min-w-11 px-2.5 text-sm",
                active
                  ? "bg-primary font-semibold text-primary-foreground"
                  : "bg-surface text-primary hover:bg-tint"
              )}
            >
              {locale.toUpperCase()}
            </button>
          );
        })}
      </div>
    </form>
  );
}
