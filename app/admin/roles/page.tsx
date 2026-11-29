import { getLocale } from "next-intl/server";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { AuditList } from "@/components/admin/AuditList";
import { copyFor, fill } from "@/components/admin/copy";
import { RolesGrid } from "@/components/admin/RolesGrid";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { getStaffProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AUDIT_LIMIT, loadAudit, loadRoles } from "../queries";

export default async function Page() {
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const c = copyFor(locale);

  if (!profile) {
    return (
      <PageContainer>
        <AdminTabs current="roles" c={c} />
        <h1 className="text-[22px] font-semibold">{c.rolesTitle}</h1>
        <Banner>{c.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const [roles, audit] = await Promise.all([loadRoles(supabase), loadAudit(supabase)]);

  return (
    <PageContainer>
      <AdminTabs current="roles" c={c} />
      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="roles-heading" className="flex min-w-0 flex-[999_1_600px] flex-col gap-3">
          <h1 id="roles-heading" className="text-[22px] font-semibold">
            {c.rolesTitle}
          </h1>
          <RolesGrid roles={roles} c={c} />
          <p className="text-[13px] text-muted-foreground">{c.rolesNote}</p>
          <p className="text-[13px] text-muted-foreground">{c.rolesReadOnly}</p>
        </section>

        <aside
          aria-labelledby="audit-heading"
          className="flex min-w-0 flex-[1_1_340px] flex-col gap-2 border border-border bg-surface p-4 text-[13px]"
        >
          <h2 id="audit-heading" className="text-lg font-semibold">
            {fill(c.auditTitle, { count: AUDIT_LIMIT })}
          </h2>
          <AuditList entries={audit} now={new Date()} locale={locale} c={c} />
        </aside>
      </div>
    </PageContainer>
  );
}
