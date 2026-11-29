import { getLocale } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { BedCard } from "@/components/nurse/BedCard";
import { nurseCopy } from "@/components/nurse/copy";
import { HandoverPanel } from "@/components/nurse/HandoverPanel";
import { getStaffProfile } from "@/lib/auth/session";
import { demoNow } from "@/lib/demo-clock";
import { nairobiDay } from "@/lib/front-desk/format";
import { createClient } from "@/lib/supabase/server";
import { loadWard } from "./ward";

export async function generateMetadata() {
  return { title: `${nurseCopy(await getLocale()).title} · GNRSH HMIS` };
}

// F8: the ward round. One card per bed on the signed-in nurse's ward, and the handover draft.
export default async function Page() {
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const copy = nurseCopy(locale);

  if (!profile) {
    return (
      <PageContainer>
        <h1 className="text-[22px] font-semibold">{copy.title}</h1>
        <Banner>{copy.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const now = demoNow();
  const ward = await loadWard(await createClient(), profile.department, now);
  const occupied = ward.beds.filter((b) => b.patient).length;
  const seen = ward.beds.filter((b) => b.status === "seen").length;

  return (
    <PageContainer className="gap-3.5 px-6 py-5">
      <div>
        <h1 className="text-[22px] font-semibold">
          {copy.occupancy(locale === "sw" ? ward.name.name_sw : ward.name.name_en, occupied, ward.beds.length)}
        </h1>
        <span className="text-[13px] text-muted-foreground">{copy.seenCount(seen)}</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ward.beds.map((bed) => (
          <BedCard key={bed.bedId} bed={bed} today={nairobiDay(now)} locale={locale} copy={copy} />
        ))}
      </div>
      <HandoverPanel locale={locale} />
    </PageContainer>
  );
}
