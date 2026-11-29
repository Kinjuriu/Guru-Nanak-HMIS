import { getLocale, getTranslations } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { BoardGrid } from "@/components/front-desk/board/BoardGrid";
import { BoardStrip } from "@/components/front-desk/board/BoardStrip";
import { LiveRefresh } from "@/components/front-desk/board/LiveRefresh";
import { NextArrivals } from "@/components/front-desk/board/NextArrivals";
import { inputClass, labelClass } from "@/components/front-desk/styles";
import { Button, buttonVariants } from "@/components/ui/button";
import { getStaffProfile } from "@/lib/auth/session";
import { NAIROBI_TZ, demoNow } from "@/lib/demo-clock";
import { buildGrid, doctorsFreeNow, nextArrivals, slotRows, stripStats, waitingWalkIns } from "@/lib/front-desk/board";
import { loadBoard } from "@/lib/front-desk/board-data";
import { formatTime, localeTag } from "@/lib/front-desk/format";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const [t, locale, profile] = await Promise.all([getTranslations("frontDesk.board"), getLocale(), getStaffProfile()]);
  const now = demoNow();
  const dayTitle = new Intl.DateTimeFormat(localeTag(locale), { weekday: "long", day: "numeric", month: "long", timeZone: NAIROBI_TZ }).format(now);

  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{t("title", { day: dayTitle })}</h1>
        <Banner>{(await getTranslations("frontDesk"))("demoNotice")}</Banner>
      </PageContainer>
    );
  }

  const data = await loadBoard(await createClient(), now, first(params.service) ?? null, locale);
  const rows = slotRows(data.day, data.open, data.close, data.minutes);
  const grid = buildGrid({ rows, minutes: data.minutes, appointments: data.appointments, shifts: data.shifts, doctorNames: data.doctorNames, now });
  const strip = stripStats(data.appointments, now);
  const arrivals = nextArrivals(data.appointments, data.doctorNames, now);
  const free = doctorsFreeNow(data.shifts, data.appointments, now);
  const walkIns = waitingWalkIns(data.appointments);

  const lines = [
    ...arrivals.map((a) => ({
      key: a.id,
      strong: formatTime(a.startsAt, locale),
      text: `${a.name}, ${a.where}, ${a.arrived ? t("arrived") : t("notArrived")}`,
    })),
    ...(arrivals.length === 0 ? [{ key: "none", text: t("noArrivals") }] : []),
    { key: "free", text: free.length > 0 ? t("freeNow", { names: free.join(", ") }) : t("nobodyFree") },
    { key: "walkins", text: t("walkInsWaiting", { count: walkIns }) },
  ];

  return (
    <PageContainer className="pb-72">
      <h1 className="text-[22px] font-semibold">{t("title", { day: dayTitle })}</h1>
      <div className="flex flex-wrap items-end gap-3">
        <form method="get" action="/front-desk/appointments" className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="service" className={labelClass}>
              {t("service")}
            </label>
            <select id="service" name="service" defaultValue={data.filterId ?? ""} className={inputClass}>
              <option value="">{t("allServices")}</option>
              {data.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="outline">
            {t("show")}
          </Button>
        </form>
        <a href="/front-desk" className={buttonVariants({ variant: "outline" })}>
          {t("checkInWalkIn")}
        </a>
      </div>
      <BoardStrip active={strip.active} waiting={strip.waiting} avgWait={strip.avgWait} list={strip.list} />
      {data.shiftsUnavailable && <Banner>{t("shiftsUnavailable")}</Banner>}
      {grid.columns.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <BoardGrid rows={rows} columns={grid.columns} cells={grid.cells} locale={locale} />
      )}
      <LiveRefresh note={t("liveNote")} />
      <NextArrivals title={t("nextArrivals")} lines={lines} minimiseLabel={t("minimise")} restoreLabel={t("restore")} />
    </PageContainer>
  );
}
