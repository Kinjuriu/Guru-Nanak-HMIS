import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PageContainer } from "@/components/layout/PageContainer";
import { DraftEditor } from "@/components/notes/DraftEditor";
import { SECTIONS, type Section } from "@/components/notes/note";
import type { OrderChip, OrderKind, Ward } from "@/components/notes/OrderChips";
import { homeForRole } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatTime } from "@/lib/front-desk/format";
import { isUuid } from "@/lib/front-desk/ids";
import { createClient } from "@/lib/supabase/server";
import { loadVisit } from "../visit";

type Sections = Record<Section, string>;

interface NoteRow {
  id: string;
  source: "audio" | "photo" | "typed";
  transcript: string | null;
  draft: (Sections & { gaps?: string[]; orders?: { kind: OrderKind; detail: string }[] }) | null;
  final: Sections | null;
  status: "draft" | "approved";
  approved_by: string | null;
  approved_at: string | null;
}

const EMPTY: Sections = { complaint: "", history: "", examination: "", assessment: "", plan: "" };

// Inpatient wards with their free beds, for the admit picker.
async function loadWards(supabase: SupabaseClient, locale: string) {
  const [wards, beds, taken] = await Promise.all([
    supabase.from("services").select("id, code, name_en, name_sw").eq("kind", "inpatient").order("name_en"),
    supabase.from("beds").select("id, ward_id, label"),
    supabase.from("admissions").select("bed_id").is("discharged_at", null).not("bed_id", "is", null),
  ]);
  if (wards.error || beds.error || taken.error) throw new Error("Could not load wards and beds");
  const occupied = new Set(taken.data.map((a) => a.bed_id));
  return wards.data.map((w) => ({
    id: w.id as string,
    code: w.code as string,
    name: (locale === "sw" ? w.name_sw : w.name_en) as string,
    beds: beds.data
      .filter((b) => b.ward_id === w.id && !occupied.has(b.id))
      .map((b) => ({ id: b.id as string, label: b.label as string }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
  }));
}

// F4: check, edit and approve the draft. With no ?note= the clinician types the note.
export default async function Page({ params, searchParams }: PageProps<"/visits/[visitId]/draft">) {
  const [{ visitId }, query, profile, locale, t] = await Promise.all([
    params,
    searchParams,
    requireRole(["doctor", "nurse", "nurse_in_charge"]),
    getLocale(),
    getTranslations("notes.draft"),
  ]);
  const supabase = await createClient();
  const visit = await loadVisit(supabase, visitId);
  if (!visit) notFound();
  const shortName = `${visit.patient.first_name[0]}. ${visit.patient.last_name}`;

  // Doctors go back to this patient on their desktop queue; others to their home.
  const { data: link } = await supabase
    .from("visits")
    .select("appointment_id")
    .eq("id", visit.id)
    .maybeSingle<{ appointment_id: string | null }>();
  const doneHref =
    profile.role === "doctor" && link?.appointment_id ? `/doctor?appointment=${link.appointment_id}` : null;

  let note: NoteRow | null = null;
  const noteId = typeof query.note === "string" ? query.note : null;
  if (noteId) {
    if (!isUuid(noteId)) notFound();
    const { data, error } = await supabase
      .from("visit_notes")
      .select("id, source, transcript, draft, final, status, approved_by, approved_at")
      .eq("id", noteId)
      .eq("visit_id", visit.id)
      .maybeSingle<NoteRow>();
    if (error) throw new Error("Could not load the note");
    if (!data) notFound();
    note = data;
  }

  if (note?.status === "approved" && note.final) {
    const [orders, approver] = await Promise.all([
      supabase.from("orders").select("kind, detail").eq("visit_id", visit.id).order("ordered_at"),
      supabase.from("staff_directory").select("full_name").eq("id", note.approved_by).maybeSingle(),
    ]);
    const at = note.approved_at ? new Date(note.approved_at) : null;
    return (
      <PageContainer className="max-w-md gap-2.5 p-4 text-[13px]">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[17px] font-semibold">{t("approvedTitle", { name: shortName })}</h1>
          <span className="border border-success px-1.5 py-0.5 text-[12px] text-success">{t("saved")}</span>
        </div>
        {at && (
          <p role="status" className="text-muted-foreground">
            {t("approvedBy", {
              name: approver.data?.full_name ?? "",
              date: formatDate(at, locale),
              time: formatTime(at, locale),
            })}
          </p>
        )}
        {SECTIONS.map((s) => (
          <section key={s} className="flex flex-col gap-1 border border-border bg-surface px-3 py-2.5">
            <h2 className="text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
              {t(`sections.${s}`)}
            </h2>
            <p className="text-[15px] leading-snug whitespace-pre-wrap">{note.final?.[s]}</p>
          </section>
        ))}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">{t("ordersTitle")}</h2>
          {orders.data?.length ? (
            <ul className="flex flex-col gap-1.5">
              {orders.data.map((o, i) => (
                <li key={i} className="border border-border bg-surface px-3 py-2">
                  {t(`kinds.${o.kind as OrderKind}`)} · {o.detail}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("noOrders")}</p>
          )}
        </section>
        <a href={doneHref ?? homeForRole(profile.role)} className="mt-2 inline-flex h-11 items-center justify-center border border-primary bg-surface px-5 font-semibold">
          {t("back")}
        </a>
      </PageContainer>
    );
  }

  const wards = await loadWards(supabase, locale);
  const draft = note?.draft;
  const draftOrders = draft?.orders ?? [];
  const admission = draftOrders.find((o) => o.kind === "admission");
  const chips: OrderChip[] = [
    ...(admission ? [{ ...admission, checked: false }] : []),
    ...draftOrders.filter((o) => o.kind !== "admission").map((o) => ({ ...o, checked: false })),
  ];
  const preferred = admission && /maternity|labour|antenatal/i.test(admission.detail) ? "MAT_WARD" : "MED_WARD";
  const defaultWard = wards.find((w) => w.code === preferred) ?? wards[0];

  return (
    <PageContainer className="max-w-md gap-2.5 p-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[17px] font-semibold">{t("title", { name: shortName })}</h1>
        <span className="border border-foreground px-1.5 py-0.5 text-[12px]">{t("notSaved")}</span>
      </div>
      <p className="text-[13px] text-muted-foreground">
        {note?.source === "audio" ? t("introAudio") : note?.source === "photo" ? t("introPhoto") : t("introTyped")}
      </p>
      <DraftEditor
        visitId={visit.id}
        noteId={note?.id ?? null}
        initial={draft ? Object.fromEntries(SECTIONS.map((s) => [s, draft[s] ?? ""])) as Sections : EMPTY}
        gaps={draft?.gaps ?? []}
        orders={chips}
        transcript={note?.transcript ?? null}
        wards={wards.map(({ id, name, beds }): Ward => ({ id, name, beds }))}
        defaultWardId={defaultWard?.id ?? ""}
        doneHref={doneHref}
      />
    </PageContainer>
  );
}
