import { getLocale } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { resultsCopy } from "@/components/results/copy";
import { Inbox } from "@/components/results/Inbox";
import { ResultDetail } from "@/components/results/ResultDetail";
import { getStaffProfile } from "@/lib/auth/session";
import { demoNow } from "@/lib/demo-clock";
import { createClient } from "@/lib/supabase/server";
import { loadPending, loadResults, resistedPrescriptions } from "./results";

type Params = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export async function generateMetadata() {
  return { title: `${resultsCopy(await getLocale()).title} · GNRSH HMIS` };
}

// F9: results inbox for the doctor's patients, with the selected report beside it.
export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const copy = resultsCopy(locale);

  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{copy.title}</h1>
        <Banner>{copy.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const [results, pending] = await Promise.all([
    loadResults(supabase, profile.staffId),
    loadPending(supabase, profile.staffId),
  ]);
  const requested = first(params.result);
  const selected = results.find((r) => r.id === requested) ?? results[0] ?? null;
  const resisted =
    selected?.kind === "culture" ? await resistedPrescriptions(supabase, selected.patientId, selected.report) : [];

  return (
    <PageContainer className="flex-col gap-5 px-6 py-5 lg:flex-row lg:flex-wrap lg:items-start">
      {first(params.error) === "seen" && <Banner className="w-full">{copy.seenError}</Banner>}
      <Inbox results={results} pending={pending} selectedId={selected?.id ?? null} locale={locale} copy={copy} />
      {selected && <ResultDetail item={selected} resisted={resisted} now={demoNow()} locale={locale} copy={copy} />}
    </PageContainer>
  );
}
