import { getTranslations } from "next-intl/server";

export interface NavItem {
  href: string;
  labelKey: string;
}

export async function Nav({ items }: { items: NavItem[] }) {
  const t = await getTranslations();
  return (
    <nav
      aria-label={t("layout.mainNav")}
      className="flex flex-wrap gap-5 text-sm"
    >
      {items.map((item) => (
        <a key={item.href} href={item.href} className="font-medium">
          {t(item.labelKey)}
        </a>
      ))}
    </nav>
  );
}
