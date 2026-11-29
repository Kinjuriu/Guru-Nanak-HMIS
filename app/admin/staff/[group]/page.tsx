import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { copyFor, fill } from "@/components/admin/copy";
import { SearchForm } from "@/components/admin/SearchForm";
import { StaffGroupNav } from "@/components/admin/StaffGroupNav";
import { UsersTable } from "@/components/admin/UsersTable";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { getStaffProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { inGroup, isStaffGroup, loadRoles, loadUsers, STAFF_GROUPS, type StaffGroup } from "../../queries";

export default async function Page({ params, searchParams }: PageProps<"/admin/staff/[group]">) {
  const [{ group }, search] = await Promise.all([params, searchParams]);
  if (!isStaffGroup(group)) notFound();
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const c = copyFor(locale);
  const title = c.links[group].title;

  if (!profile) {
    return (
      <PageContainer>
        <AdminTabs current="staff" c={c} />
        <h1 className="text-[22px] font-semibold">{fill(c.staffTitle, { group: title, count: 0 })}</h1>
        <Banner>{c.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const [users, roles] = await Promise.all([loadUsers(supabase), loadRoles(supabase)]);
  const counts = Object.fromEntries(
    (Object.keys(STAFF_GROUPS) as StaffGroup[]).map((g) => [g, users.filter((u) => inGroup(u, g, roles)).length])
  ) as Record<StaffGroup, number>;
  const raw = Array.isArray(search.q) ? search.q[0] : search.q;
  const query = (raw ?? "").trim().slice(0, 80);
  const members = users.filter((u) => inGroup(u, group, roles));
  const shown = query ? members.filter((u) => u.fullName.toLowerCase().includes(query.toLowerCase())) : members;

  return (
    <PageContainer>
      <AdminTabs current="staff" c={c} />
      <StaffGroupNav current={group} counts={counts} c={c} />
      <section aria-labelledby="staff-heading" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 id="staff-heading" className="text-[22px] font-semibold">
              {fill(c.staffTitle, { group: title, count: members.length })}
            </h1>
            <p className="text-[13px] text-muted-foreground">{c.links[group].help}</p>
          </div>
          <SearchForm
            action={`/admin/staff/${group}`}
            query={query}
            label={c.searchLabel}
            placeholder={c.searchPlaceholder}
            searchLabel={c.search}
            clearLabel={c.clear}
          />
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.noStaff}</p>
        ) : (
          <UsersTable users={shown} roles={roles} myStaffId={profile.staffId} showCadre c={c} />
        )}
        <p className="text-[13px] text-muted-foreground">{c.nextSteps[0]}</p>
      </section>
    </PageContainer>
  );
}
