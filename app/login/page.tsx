import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DemoRoleSwitcher } from "@/components/auth/DemoRoleSwitcher";
import { LoginForm } from "@/components/auth/LoginForm";
import { PageContainer } from "@/components/layout/PageContainer";
import { homeForRole } from "@/lib/auth/roles";
import { getStaffProfile } from "@/lib/auth/session";
import { isDemoEnabled } from "@/lib/demo-role";

export default async function LoginPage() {
  const profile = await getStaffProfile();
  if (profile) redirect(homeForRole(profile.role));

  const t = await getTranslations("login");
  return (
    <PageContainer className="max-w-md">
      <h1 className="text-[22px] font-semibold">{t("title")}</h1>
      <LoginForm />
      {isDemoEnabled() && <DemoRoleSwitcher />}
    </PageContainer>
  );
}
