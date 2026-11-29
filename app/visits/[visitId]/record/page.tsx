import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/layout/PageContainer";
import { ConsentBanner } from "@/components/notes/ConsentBanner";
import { PatientCard } from "@/components/notes/PatientCard";
import { RecordPanel } from "@/components/notes/RecordPanel";
import { createClient } from "@/lib/supabase/server";
import { loadVisit } from "../visit";

export async function generateMetadata() {
  const t = await getTranslations("notes.record");
  return { title: `${t("title")} · GNRSH HMIS` };
}

// F3: record the visit (with consent) or photograph handwritten notes.
export default async function Page({ params }: PageProps<"/visits/[visitId]/record">) {
  const { visitId } = await params;
  const visit = await loadVisit(await createClient(), visitId);
  if (!visit) notFound();

  return (
    <PageContainer className="min-h-[calc(100dvh-80px)] max-w-md gap-3.5 p-4">
      <PatientCard visit={visit} />
      <ConsentBanner consent={visit.patient.consent_recording} consentAt={visit.patient.consent_at} />
      <RecordPanel visitId={visit.id} consent={visit.patient.consent_recording} />
    </PageContainer>
  );
}
