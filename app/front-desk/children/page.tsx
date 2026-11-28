import { getLocale, getTranslations } from "next-intl/server";
import { ChildResults } from "@/components/front-desk/ChildResults";
import { PhoneSearchForm } from "@/components/front-desk/PhoneSearchForm";
import { RegisterChildForm } from "@/components/front-desk/RegisterChildForm";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { getStaffProfile } from "@/lib/auth/session";
import { demoNow } from "@/lib/demo-clock";
import { findChildrenByGuardianPhone } from "@/lib/front-desk/children";
import { nairobiDay } from "@/lib/front-desk/format";
import { normalizePhone } from "@/lib/front-desk/phone";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const [t, locale, profile] = await Promise.all([getTranslations("frontDesk"), getLocale(), getStaffProfile()]);
  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{t("children.title")}</h1>
        <Banner>{t("demoNotice")}</Banner>
      </PageContainer>
    );
  }

  const now = demoNow();
  const rawPhone = first(params.phone)?.trim() ?? "";
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  const phoneInvalid = rawPhone !== "" && phone === null;
  const found = phone ? await findChildrenByGuardianPhone(await createClient(), phone, now) : null;
  const prefill = found?.prefill ?? (phone ? { name: "", relationship: "", phone, patientId: null } : null);
  const owners = found?.owners.map((o) => `${o.name} (${o.relationship})`).join(", ") ?? "";

  return (
    <PageContainer>
      <h1 className="text-[22px] font-semibold">{t("children.title")}</h1>
      <PhoneSearchForm
        action="/front-desk/children"
        label={t("children.phoneLabel")}
        submitLabel={t("children.submit")}
        value={rawPhone}
        error={phoneInvalid ? t("errors.invalidPhone") : null}
      />
      {found && found.children.length > 0 && (
        <>
          <p className="text-sm">
            {owners && <strong>{t("children.belongs", { owners })}</strong>}{" "}
            {t("children.linkedCount", { count: found.children.length })}
          </p>
          <ChildResults items={found.children} phone={phone ?? ""} locale={locale} />
          <p className="text-sm text-muted-foreground">{t("children.hint")}</p>
        </>
      )}
      {found && found.children.length === 0 && <p className="text-sm text-muted-foreground">{t("children.empty")}</p>}
      <RegisterChildForm prefill={prefill} maxDate={nairobiDay(now)} />
    </PageContainer>
  );
}
