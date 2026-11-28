import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/layout/PageContainer";
import type { Segment } from "@/lib/auth/roles";
import { getStaffProfile } from "@/lib/auth/session";

export async function RoleHome({ segment, screens }: { segment: Segment; screens: string[] }) {
  const t = await getTranslations("roleHome");
  const profile = await getStaffProfile();

  return (
    <PageContainer>
      <h1 className="text-[22px] font-semibold">{t(`titles.${segment}`)}</h1>
      {profile ? (
        <p className="text-sm">
          {t("greeting", { name: profile.fullName })}
          {profile.department ? ` ${t("department", { department: profile.department })}` : ""}
        </p>
      ) : (
        <p className="text-sm">{t("demoGreeting")}</p>
      )}
      <section aria-labelledby="screens-heading" className="flex flex-col gap-2">
        <h2 id="screens-heading" className="text-lg font-semibold">
          {t("screensHeading")}
        </h2>
        <ul className="list-disc pl-5 text-sm">
          {screens.map((code) => (
            <li key={code}>{t(`screens.${code}`)}</li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t("comingSoon")}</p>
      </section>
    </PageContainer>
  );
}
