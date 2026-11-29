import { getLocale, getTranslations } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { BookingPanel, type ServiceOption } from "@/components/front-desk/BookingPanel";
import { Confirmation, type ConfirmationData } from "@/components/front-desk/Confirmation";
import { DuplicateBanner, type BannerItem } from "@/components/front-desk/DuplicateBanner";
import { PhoneSearchForm } from "@/components/front-desk/PhoneSearchForm";
import { ResultsTable } from "@/components/front-desk/ResultsTable";
import { getStaffProfile } from "@/lib/auth/session";
import { demoNow } from "@/lib/demo-clock";
import { BookingUnavailable, loadAvailability, type Availability } from "@/lib/front-desk/availability";
import { guardiansOf } from "@/lib/front-desk/children";
import { findings, isUndecided } from "@/lib/front-desk/duplicates";
import { isUuid } from "@/lib/front-desk/ids";
import { normalizePhone } from "@/lib/front-desk/phone";
import { getPatient, getPatients, getSetting, searchByPhone, staffNames, RESULT_LIMIT } from "@/lib/front-desk/queries";
import { formatTime, formatWeekday, nairobiDay } from "@/lib/front-desk/format";
import { fullName } from "@/lib/front-desk/types";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

interface AppointmentRow {
  starts_at: string;
  staff_id: string | null;
  services: { name_en: string; name_sw: string } | { name_en: string; name_sw: string }[] | null;
}

const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const [t, locale, profile] = await Promise.all([getTranslations("frontDesk"), getLocale(), getStaffProfile()]);

  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{t("search.title")}</h1>
        <Banner>{t("demoNotice")}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const now = demoNow();
  const rawPhone = first(params.phone)?.trim() ?? "";
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  const phoneInvalid = rawPhone !== "" && phone === null;
  const patientParam = first(params.patient);
  const patientId = isUuid(patientParam) ? patientParam : null;

  // A free slot picked on the appointments board travels through search and Open
  // links; booking re-validates it, so it carries no authority.
  const slotParam = first(params.slot) ?? "";
  const [slotDoctor, slotIso] = slotParam.split("|");
  const slotStart = new Date(slotIso ?? "");
  const carriedService = first(params.service);
  const carry: Record<string, string> =
    isUuid(slotDoctor) && !Number.isNaN(slotStart.getTime()) && isUuid(carriedService)
      ? { service: carriedService, slot: `${slotDoctor}|${slotStart.toISOString()}` }
      : {};

  const search = phone ? await searchByPhone(supabase, phone, now) : null;
  const rows = search?.rows ?? [];

  let bannerItems: BannerItem[] = [];
  const linked = new Map<string, string>();
  let duplicateCheckFailed = false;
  if (rows.length > 0) {
    const threshold = Number(await getSetting<number>(supabase, "duplicate_score_threshold", 0.6));
    const result = await findings(supabase, rows.map((r) => r.patient.id), threshold);
    duplicateCheckFailed = result.failed;
    const known = new Map(rows.map((r) => [r.patient.id, r.patient]));
    const missing = [...new Set(result.findings.map((f) => f.otherId))].filter((id) => !known.has(id));
    for (const p of await getPatients(supabase, missing)) known.set(p.id, p);
    for (const f of result.findings) {
      const a = known.get(f.patientId);
      const b = known.get(f.otherId);
      if (!a || !b) continue;
      if (f.row?.status === "same_person") {
        linked.set(a.id, b.hospital_number);
        linked.set(b.id, a.hospital_number);
      } else if (isUndecided(f)) {
        bannerItems = [
          ...bannerItems,
          {
            key: `${f.patientId}-${f.otherId}`,
            patientId: f.patientId,
            otherId: f.otherId,
            name: fullName(a),
            otherNumber: b.hospital_number,
            otherName: fullName(b),
            escalated: f.row?.status === "escalated",
          },
        ];
      }
    }
  }

  const patient = patientId ? await getPatient(supabase, patientId) : null;
  let panel: React.ReactNode = null;
  let slotGone = false;
  let confirmation: ConfirmationData | null = null;
  if (patient) {
    const { data: serviceData, error: serviceError } = await supabase
      .from("services")
      .select("id, code, name_en, name_sw")
      .eq("kind", "outpatient")
      .order("name_en");
    if (serviceError) throw new Error("Could not load services");
    const services: ServiceOption[] = (serviceData ?? []).map((s) => ({
      id: s.id as string,
      label: locale === "sw" ? (s.name_sw as string) : (s.name_en as string),
    }));
    const requested = first(params.service);
    const serviceId =
      services.find((s) => s.id === requested)?.id ??
      (serviceData ?? []).find((s) => s.code === "GEN")?.id ??
      services[0]?.id;
    const minutes = Number(await getSetting<number>(supabase, "appointment_minutes", 30)) || 30;
    let availability: Availability = { doctors: [], slots: new Map() };
    let preselect: string | undefined;
    let unavailable = false;
    if (serviceId) {
      try {
        availability = await loadAvailability(supabase, serviceId, now, minutes, 3);
        if (carry.slot && carry.service === serviceId) {
          const full = await loadAvailability(supabase, serviceId, now, minutes, Infinity);
          const match = (full.slots.get(slotDoctor) ?? []).find((s) => s.startsAt.getTime() === slotStart.getTime());
          if (match) {
            const shown = availability.slots.get(slotDoctor) ?? [];
            if (!shown.some((s) => s.startsAt.getTime() === match.startsAt.getTime())) {
              availability.slots.set(slotDoctor, [...shown, match].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()));
            }
            preselect = carry.slot;
          } else {
            slotGone = true;
          }
        }
      } catch (error) {
        if (!(error instanceof BookingUnavailable)) throw error;
        unavailable = true;
      }
    }
    panel = serviceId ? (
      <BookingPanel
        patient={patient}
        phone={phone ?? ""}
        services={services}
        serviceId={serviceId}
        availability={availability}
        unavailable={unavailable}
        preselect={preselect}
        now={now}
        locale={locale}
      />
    ) : (
      <Banner>{t("booking.noService")}</Banner>
    );

    const kind = first(params.booked) ? "booked" : first(params.checkedIn) ? "checkedIn" : null;
    const appointmentId = first(kind === "booked" ? params.booked : params.checkedIn);
    if (kind && isUuid(appointmentId)) {
      const { data, error } = await supabase
        .from("appointments")
        .select("starts_at, staff_id, services(name_en, name_sw)")
        .eq("id", appointmentId)
        .eq("patient_id", patient.id)
        .maybeSingle();
      if (error) throw new Error("Could not load the appointment");
      if (data) {
        const row = data as unknown as AppointmentRow;
        const service = one(row.services);
        const smsEnabled = Boolean(await getSetting<boolean>(supabase, "sms_confirmations", true));
        let smsPhone = patient.phone;
        if (!smsPhone) smsPhone = (await guardiansOf(supabase, [patient.id]))[0]?.phone ?? null;
        confirmation = {
          kind,
          startsAt: row.starts_at,
          serviceEn: service?.name_en ?? "",
          serviceSw: service?.name_sw ?? "",
          doctor: row.staff_id ? ((await staffNames(supabase, [row.staff_id])).get(row.staff_id) ?? null) : null,
          patientLanguage: patient.preferred_language,
          smsEnabled,
          smsPhone,
        };
      }
    }
  }

  let pickNote: string | null = null;
  if (carry.slot && !patient) {
    const doctor = (await staffNames(supabase, [slotDoctor])).get(slotDoctor) ?? "";
    const day = nairobiDay(slotStart) === nairobiDay(now) ? t("booking.today") : formatWeekday(slotStart, locale);
    pickNote = t("booking.pickPatient", { time: `${day} ${formatTime(slotStart, locale)}`, doctor });
  }

  return (
    <PageContainer className="lg:flex-row lg:flex-wrap lg:items-start">
      <section className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
        <h1 className="text-[22px] font-semibold">{t("search.title")}</h1>
        <PhoneSearchForm
          action="/front-desk"
          label={t("search.phoneLabel")}
          submitLabel={t("search.submit")}
          value={rawPhone}
          error={phoneInvalid ? t("errors.invalidPhone") : null}
          hidden={carry}
        />
        {pickNote && <Banner variant="success">{pickNote}</Banner>}
        {slotGone && <Banner>{t("booking.slotGone")}</Banner>}
        {confirmation && <Confirmation data={confirmation} locale={locale} />}
        {duplicateCheckFailed && <Banner>{t("dup.warning")}</Banner>}
        <DuplicateBanner items={bannerItems} />
        {phone && rows.length === 0 && <p className="text-sm text-muted-foreground">{t("results.none")}</p>}
        {rows.length > 0 && (
          <>
            <p className="text-sm text-muted-foreground">{t("results.count", { count: rows.length })}</p>
            <ResultsTable rows={rows} phone={phone ?? ""} locale={locale} linked={linked} extra={carry} />
            {search?.truncated && (
              <p className="text-sm text-muted-foreground">{t("results.truncated", { count: RESULT_LIMIT })}</p>
            )}
          </>
        )}
      </section>
      {panel && <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-3">{panel}</div>}
    </PageContainer>
  );
}
