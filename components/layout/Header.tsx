import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { LanguageToggle } from "./LanguageToggle";
import { Nav, type NavItem } from "./Nav";

export async function Header({ navItems }: { navItems: NavItem[] }) {
  const t = await getTranslations("layout");
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b-4 border-brand-yellow bg-surface px-6 py-2.5">
      <Image
        src="/gnrsh-logo.png"
        alt={t("logoAlt")}
        width={132}
        height={44}
        priority
        className="h-11 w-auto"
      />
      <Nav items={navItems} />
      <div className="flex items-center gap-3 text-sm">
        <LanguageToggle />
        <span>{t("notSignedIn")}</span>
      </div>
    </header>
  );
}
