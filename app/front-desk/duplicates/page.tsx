import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { DecisionForm } from "@/components/front-desk/DecisionForm";
import { DuplicateCompare } from "@/components/front-desk/DuplicateCompare";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { getStaffProfile } from "@/lib/auth/session";
import { candidatesFor, findPairRow } from "@/lib/front-desk/duplicates";
import { formatDate } from "@/lib/front-desk/format";
import { isUuid } from "@/lib/front-desk/ids";
import { completedVisits, getPatientDetail, getSetting, staffNames } from "@/lib/front-desk/queries";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const sameAllergies = (a: string[], b: string[]) => {
  const norm = (list: string[]) => [...new Set(list.map((x) => x.trim().toLowerCase()))].sort().join("|");
  return norm(a) === norm(b);
};
const capitalise = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const patientId = first(params.patient);
  const otherId = first(params.other);
  if (!isUuid(patientId) || !isUuid(otherId) || patientId === otherId) redirect("/front-desk");

  const [t, locale, profile] = await Promise.all([getTranslations("frontDesk"), getLocale(), getStaffProfile()]);
  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{t("compare.title")}</h1>
        <Banner>{t("demoNotice")}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const [a, b] = await Promise.all([getPatientDetail(supabase, patientId), getPatientDetail(supabase, otherId)]);
  const threshold = Number(await getSetting<number>(supabase, "duplicate_score_threshold", 0.6));
  const [candidates, row] = await Promise.all([candidatesFor(supabase, patientId, threshold), findPairRow(supabase, patientId, otherId)]);
  const candidate = candidates.find((c) => c.other_id === otherId);
  const back = <a href="/front-desk" className="text-sm font-medium underline">{t("compare.back")}</a>;

  if (!a || !b || (!candidate && !row)) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{t("compare.title")}</h1>
        <Banner>{t("compare.notDuplicate")}</Banner>
        {back}
      </PageContainer>
    );
  }

  const [visitsA, visitsB] = await Promise.all([completedVisits(supabase, a.id), completedVisits(supabase, b.id)]);
  const reason = capitalise(candidate?.reason ?? row!.reason);
  const final = row && (row.status === "same_person" || row.status === "different_people");

  const decidedBy = row?.decided_by
    ? ((await staffNames(supabase, [row.decided_by])).get(row.decided_by) ?? t("compare.unknownStaff"))
    : "";

  return (
    <PageContainer>
      <h1 className="text-[22px] font-semibold">{t("compare.title")}</h1>
      <p className="text-sm">{t("compare.intro", { reason })}</p>
      <DuplicateCompare
        locale={locale}
        records={[
          { patient: a, visits: visitsA },
          { patient: b, visits: visitsB },
        ]}
      />
      {!sameAllergies(a.allergies, b.allergies) && <Banner>{t("compare.differ")}</Banner>}
      {row && row.status !== "open" && (
        <Banner variant={final ? "success" : "warning"}>
          <strong>{t(`compare.decision.${row.status}`)}</strong>
          {row.decided_at && row.decision_note
            ? ` ${t("compare.decidedBy", { name: decidedBy, date: formatDate(row.decided_at, locale), note: row.decision_note })}`
            : ""}
        </Banner>
      )}
      {!final && <DecisionForm patientId={a.id} otherId={b.id} />}
      {back}
    </PageContainer>
  );
}
