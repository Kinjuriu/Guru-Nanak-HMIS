import { getLocale, getTranslations } from "next-intl/server";
import { ageYears, formatDate } from "@/lib/front-desk/format";
import type { VisitSummary } from "@/app/visits/[visitId]/visit";

export async function PatientCard({ visit }: { visit: VisitSummary }) {
  const [t, locale] = await Promise.all([getTranslations("notes.patientCard"), getLocale()]);
  const { patient, lastVisit } = visit;
  const name = (n: { name_en: string; name_sw: string } | null) => (n ? (locale === "sw" ? n.name_sw : n.name_en) : "");

  return (
    <section
      aria-label={`${patient.first_name} ${patient.last_name}`}
      className="flex flex-col gap-1 border border-border bg-surface p-3.5"
    >
      <h1 className="text-[17px] font-semibold">
        {patient.first_name} {patient.last_name}
      </h1>
      <p className="text-[13px] text-muted-foreground">
        {t("meta", {
          sex: patient.sex,
          age: ageYears(patient.date_of_birth, new Date(visit.startedAt)),
          number: patient.hospital_number,
          service: name(visit.service),
        })}
      </p>
      <p className="line-clamp-2 text-[13px] text-muted-foreground">
        {lastVisit
          ? t("lastVisit", {
              date: formatDate(lastVisit.startedAt, locale),
              summary: lastVisit.assessment ?? name(lastVisit.service),
            })
          : t("firstVisit")}
      </p>
    </section>
  );
}
