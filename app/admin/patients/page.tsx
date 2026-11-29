import { getLocale } from "next-intl/server";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { copyFor, fill } from "@/components/admin/copy";
import { PatientsTable } from "@/components/admin/PatientsTable";
import { SearchForm } from "@/components/admin/SearchForm";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { getStaffProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { searchPatients } from "../queries";

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: PageProps<"/admin/patients">) {
  const params = await searchParams;
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const c = copyFor(locale);

  if (!profile) {
    return (
      <PageContainer>
        <AdminTabs current="patients" c={c} />
        <h1 className="text-[22px] font-semibold">{fill(c.patientsTitle, { count: 0 })}</h1>
        <Banner>{c.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const query = (first(params.q) ?? "").trim().slice(0, 80);
  const requested = Math.max(1, Math.floor(Number(first(params.page)) || 1));
  const supabase = await createClient();
  const result = await searchPatients(supabase, query, requested);
  const { page, pages } = result;
  const pageHref = (n: number) => `/admin/patients?${new URLSearchParams({ ...(query ? { q: query } : {}), page: String(n) })}`;

  return (
    <PageContainer>
      <AdminTabs current="patients" c={c} />
      <section aria-labelledby="patients-heading" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 id="patients-heading" className="text-[22px] font-semibold">
            {fill(c.patientsTitle, { count: result.total })}
          </h1>
          <SearchForm
            action="/admin/patients"
            query={query}
            label={c.patientSearchLabel}
            placeholder={c.patientSearchPlaceholder}
            searchLabel={c.search}
            clearLabel={c.clear}
          />
        </div>
        <p className="text-[13px] text-muted-foreground">{c.patientsReadOnly}</p>
        {result.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.noPatients}</p>
        ) : (
          <PatientsTable rows={result.rows} now={new Date()} c={c} />
        )}
        {pages > 1 && (
          <nav aria-label={fill(c.pageOf, { page, pages })} className="flex flex-wrap items-center gap-3 text-sm">
            {page > 1 && (
              <a href={pageHref(page - 1)} className="inline-flex min-h-11 items-center">
                {c.previous}
              </a>
            )}
            <span className="text-muted-foreground">{fill(c.pageOf, { page, pages })}</span>
            {page < pages && (
              <a href={pageHref(page + 1)} className="inline-flex min-h-11 items-center">
                {c.next}
              </a>
            )}
          </nav>
        )}
      </section>
    </PageContainer>
  );
}
