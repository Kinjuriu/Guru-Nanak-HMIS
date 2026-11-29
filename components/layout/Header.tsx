import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { DemoUserArea } from "@/components/auth/DemoUserArea";
import { Button } from "@/components/ui/button";
import { homeForRole, type RoleName } from "@/lib/auth/roles";
import { signOut } from "@/lib/auth/actions";
import type { StaffProfile } from "@/lib/auth/session";
import { isDemoEnabled } from "@/lib/demo-role";
import { LanguageToggle } from "./LanguageToggle";
import { Nav, type NavItem } from "./Nav";

function navItemsFor(role: RoleName): NavItem[] {
  if (role === "front_desk") {
    return [
      { href: "/front-desk", labelKey: "nav.patients" },
      { href: "/front-desk/appointments", labelKey: "nav.appointments" },
      { href: "/front-desk/children", labelKey: "nav.children" },
    ];
  }
  if (role === "doctor") {
    return [
      { href: "/doctor", labelKey: "nav.myPatients" },
      { href: "/doctor/results", labelKey: "nav.results" },
    ];
  }
  if (role === "nurse" || role === "nurse_in_charge") {
    return [{ href: "/nurse", labelKey: "nav.wardRound" }];
  }
  if (role === "admin") {
    return [
      { href: "/admin", labelKey: "nav.usersSettings" },
      { href: "/admin/roles", labelKey: "nav.rolesAudit" },
    ];
  }
  if (role === "shift_manager") {
    return [
      { href: homeForRole(role), labelKey: "nav.home" },
      { href: "/staffing/cover", labelKey: "nav.shiftCover" },
    ];
  }
  return [{ href: homeForRole(role), labelKey: "nav.home" }];
}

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
      {profile && <Nav items={navItemsFor(profile.role)} />}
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
