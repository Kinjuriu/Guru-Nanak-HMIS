import { getLocale, getTranslations } from "next-intl/server";
import { loadVisitForNote } from "@/app/api/visit-note/_lib/context";
import { loadVisit } from "@/app/visits/[visitId]/visit";
import { CallInForm } from "@/components/doctor/CallInForm";
import { doctorCopy } from "@/components/doctor/copy";
import { NextPatient } from "@/components/doctor/NextPatient";
import { NotePanel, type ApprovedSummary } from "@/components/doctor/NotePanel";
import { PatientChart } from "@/components/doctor/PatientChart";
import { Queue } from "@/components/doctor/Queue";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { getStaffProfile } from "@/lib/auth/session";
import { demoNow } from "@/lib/demo-clock";
import { formatTime } from "@/lib/front-desk/format";
import { createClient } from "@/lib/supabase/server";
import { loadApprovedNote, loadQueue, loadVisitExtras } from "./queue";

type Params = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export async function generateMetadata() {
  return { title: `${doctorCopy(await getLocale()).title} · GNRSH HMIS` };
}

// F7: the doctor's queue, the selected patient's chart and the note actions.
export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const copy = doctorCopy(locale);

  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{copy.title}</h1>
        <Banner>{copy.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const queue = await loadQueue(supabase, profile.staffId, demoNow());
  const requested = first(params.appointment);
  const selected = queue.find((q) => q.appointmentId === requested) ?? queue[0] ?? null;
  const next = queue.find((q) => q.status === "checked_in");

  const visitId = selected?.visitId ?? null;
  const [visit, note, extras, approvedNote] = visitId
    ? await Promise.all([
        loadVisit(supabase, visitId),
        loadVisitForNote(supabase, visitId),
        loadVisitExtras(supabase, visitId),
        loadApprovedNote(supabase, visitId),
      ])
    : [null, null, null, null];

  let approved: ApprovedSummary | null = null;
  if (visitId && approvedNote) {
    const t = await getTranslations("notes.draft");
    const kind = (k: string) => (["lab", "imaging", "prescription", "follow_up"].includes(k) ? t(`kinds.${k as "lab"}`) : k);
    const ward = approvedNote.admission?.ward;
    approved = {
      href: `/visits/${visitId}/draft?note=${approvedNote.id}`,
      time: approvedNote.approvedAt ? formatTime(new Date(approvedNote.approvedAt), locale) : null,
      assessment: approvedNote.assessment,
      orders: approvedNote.orders.map((o) => `${kind(o.kind)}: ${o.detail}`),
      admission: approvedNote.admission
        ? copy.admitted(ward ? (locale === "sw" ? ward.name_sw : ward.name_en) : "", approvedNote.admission.bed)
        : null,
    };
  }

  const callInHere =
    selected?.status === "checked_in" ? (
      <CallInForm appointmentId={selected.appointmentId} label={copy.callIn} className="min-h-11" />
    ) : null;

  return (
    <>
      <PageContainer className="flex-col gap-5 px-6 py-5 lg:flex-row lg:flex-wrap lg:items-start">
        {first(params.error) === "callIn" && <Banner className="w-full">{copy.callInError}</Banner>}
        <Queue items={queue} selectedId={selected?.appointmentId ?? null} copy={copy} />
        {visit && note && extras ? (
          <PatientChart visit={visit} context={note.context} extras={extras} locale={locale} copy={copy} action={callInHere} />
        ) : (
          <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-3 text-[13px]">
            {selected ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border border-border bg-surface p-3.5">
                <h1 className="text-lg font-semibold">{selected.name}</h1>
                {callInHere}
              </div>
            ) : (
              <p className="text-muted-foreground">{queue.length ? copy.selectPatient : copy.emptyQueue}</p>
            )}
          </section>
        )}
        {selected && <NotePanel visitId={visit ? visitId : null} approved={approved} copy={copy} />}
      </PageContainer>
      {next && (
        <NextPatient
          key={next.appointmentId}
          appointmentId={next.appointmentId}
          name={next.name}
          detail={[copy.waiting(next.waitMinutes), next.service ? (locale === "sw" ? next.service.name_sw : next.service.name_en) : null]
            .filter(Boolean)
            .join(" · ")}
          labels={{ nextPatient: copy.nextPatient, minimise: copy.minimise, expand: copy.expand, callIn: copy.callIn }}
        />
      )}
    </>
  );
}
