import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { DemoUserArea } from "@/components/auth/DemoUserArea";
import { Button } from "@/components/ui/button";
import { homeForRole } from "@/lib/auth/roles";
import { signOut } from "@/lib/auth/actions";
import type { StaffProfile } from "@/lib/auth/session";
import { isDemoEnabled } from "@/lib/demo-role";
import { LanguageToggle } from "./LanguageToggle";
import { Nav } from "./Nav";

export async function Header({ profile }: { profile: StaffProfile | null }) {
  const t = await getTranslations();
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b-4 border-brand-yellow bg-surface px-6 py-2.5">
      <Image
        src="/gnrsh-logo.png"
        alt={t("layout.logoAlt")}
        width={132}
        height={44}
        priority
        className="h-11 w-auto"
      />
      {profile && <Nav items={[{ href: homeForRole(profile.role), labelKey: "nav.home" }]} />}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {!profile && isDemoEnabled() && <DemoUserArea />}
        <LanguageToggle />
        {profile && (
          <>
            <span>
              {profile.fullName} · {t(`roles.${profile.role}`)}
            </span>
            <form action={signOut}>
              <Button type="submit" size="sm" variant="outline">
                {t("layout.signOut")}
              </Button>
            </form>
          </>
        )}
      </div>
    </header>
  );
}
