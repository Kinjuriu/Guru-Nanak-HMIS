import { getLocale } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { CandidateTable, HiddenLine, LicenceNote } from "@/components/staffing/CandidateTable";
import { copyFor, fill } from "@/components/staffing/copy";
import { CoverButton } from "@/components/staffing/CoverButton";
import { CoverStatus } from "@/components/staffing/CoverStatus";
import { ShiftList } from "@/components/staffing/ShiftList";
import { shiftWhen } from "@/components/staffing/time";
import { getStaffProfile } from "@/lib/auth/session";
import { demoNow } from "@/lib/demo-clock";
import { isUuid } from "@/lib/front-desk/ids";
import { createClient } from "@/lib/supabase/server";
import { getShift, loadCandidates, offersFor, staffNames, uncoveredShifts } from "./queries";

type Params = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const c = copyFor(locale);
  // "Tonight 19:00 to 07:00" reads as "tonight ..." mid-sentence; dates keep their capitals.
  const lowerFirst = (value: string) =>
    [c.tonight, c.today, c.tomorrow].some((w) => value.startsWith(w))
      ? value.charAt(0).toLowerCase() + value.slice(1)
      : value;

  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{fill(c.title, { count: 0 })}</h1>
        <Banner>{c.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const now = demoNow();
  const shifts = await uncoveredShifts(supabase, now);
  const requested = first(params.shift);
  const selected = shifts.find((s) => s.id === requested) ?? shifts[0] ?? null;

  const coveredId = first(params.covered);
  let coveredNotice: string | null = null;
  if (isUuid(coveredId)) {
    const done = await getShift(supabase, coveredId);
    if (done?.status === "covered" && done.covered_by) {
      const name = (await staffNames(supabase, [done.covered_by])).get(done.covered_by) ?? "";
      coveredNotice = fill(c.covered, {
        name,
        service: locale === "sw" ? done.serviceSw : done.serviceEn,
        when: lowerFirst(shiftWhen(done.starts_at, done.ends_at, now, locale, c)),
      });
    }
  }

  let detail: React.ReactNode = null;
  if (selected) {
    const [{ candidates, hidden }, offers] = await Promise.all([
      loadCandidates(supabase, selected, now),
      offersFor(supabase, selected.id),
    ]);
    const missing = offers.map((o) => o.staffId).filter((id) => !candidates.some((p) => p.staffId === id));
    const names = await staffNames(supabase, missing);
    const notAsked = candidates.filter((p) => !offers.some((o) => o.staffId === p.staffId));
    const service = locale === "sw" ? selected.serviceSw : selected.serviceEn;
    detail = (
      <section aria-labelledby="candidates-heading" className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
        <h2 id="candidates-heading" className="text-lg font-semibold">
          {fill(c.candidatesTitle, {
            service,
            when: lowerFirst(shiftWhen(selected.starts_at, selected.ends_at, now, locale, c)),
          })}
        </h2>
        <p className="text-[13px] text-muted-foreground">{c.candidatesHelp}</p>
        {candidates.length === 0 ? (
          <Banner>{c.noCandidates}</Banner>
        ) : (
          <>
            <CandidateTable
              shiftId={selected.id}
              candidates={candidates}
              offers={offers}
              now={now}
              locale={locale}
              c={c}
            />
            <div className="flex flex-wrap items-center gap-2">
              {notAsked.length > 0 && (
                <CoverButton
                  kind="all"
                  shiftId={selected.id}
                  label={fill(c.offerAll, { count: notAsked.length })}
                  errors={c.errors}
                  pendingLabel={c.pending}
                />
              )}
              <LicenceNote candidates={candidates} c={c} />
            </div>
          </>
        )}
        <HiddenLine hidden={hidden} c={c} />
        <CoverStatus
          shift={selected}
          offers={offers}
          candidates={candidates}
          names={names}
          now={now}
          locale={locale}
          c={c}
        />
      </section>
    );
  }

  return (
    <PageContainer className="lg:flex-row lg:flex-wrap lg:items-start">
      <section aria-labelledby="shifts-heading" className="flex min-w-0 flex-[1_1_380px] flex-col gap-3">
        <h1 id="shifts-heading" className="text-[22px] font-semibold">
          {fill(c.title, { count: shifts.length })}
        </h1>
        {coveredNotice && <Banner variant="success">{coveredNotice}</Banner>}
        {shifts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.none}</p>
        ) : (
          <ShiftList shifts={shifts} selectedId={selected?.id ?? null} now={now} locale={locale} c={c} />
        )}
      </section>
      {detail}
    </PageContainer>
  );
}
