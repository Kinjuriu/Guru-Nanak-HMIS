import { getLocale } from "next-intl/server";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { copyFor, fill } from "@/components/admin/copy";
import { ManageLinks, type ManageLink } from "@/components/admin/ManageLinks";
import { SearchForm } from "@/components/admin/SearchForm";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { UsersTable } from "@/components/admin/UsersTable";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { getStaffProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { countPatients, inGroup, loadRoles, loadSettings, loadUsers, STAFF_GROUPS, type StaffGroup } from "./queries";

// https://<ref>.supabase.co -> the project's Auth users page in the Supabase dashboard.
function accountsUrl(): string | null {
  const ref = process.env.NEXT_PUBLIC_SUPABASE_URL?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
  return ref ? `https://supabase.com/dashboard/project/${ref}/auth/users` : null;
}

type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  const c = copyFor(locale);

  if (!profile) {
    return (
      <PageContainer>
        <AdminTabs current="users" c={c} />
        <h1 className="text-[22px] font-semibold">{fill(c.usersTitle, { count: 0 })}</h1>
        <Banner>{c.demoNotice}</Banner>
      </PageContainer>
    );
  }

  const supabase = await createClient();
  const [users, roles, settings, patientCount] = await Promise.all([
    loadUsers(supabase),
    loadRoles(supabase),
    loadSettings(supabase),
    countPatients(supabase),
  ]);
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, 80);
  const accounts = accountsUrl();
  const links: ManageLink[] = [
    ...(Object.keys(STAFF_GROUPS) as StaffGroup[]).map((g) => ({
      key: g,
      href: `/admin/staff/${g}`,
      count: users.filter((u) => inGroup(u, g, roles)).length,
    })),
    { key: "patients", href: "/admin/patients", count: patientCount },
    { key: "roles", href: "/admin/roles" },
    { key: "audit", href: "/admin/roles#audit-heading" },
    { key: "settings", href: "#settings-heading" },
    ...(accounts ? [{ key: "accounts", href: accounts, external: true }] : []),
  ];
  const shown = query ? users.filter((u) => u.fullName.toLowerCase().includes(query.toLowerCase())) : users;

  return (
    <PageContainer>
      <AdminTabs current="users" c={c} />
      <ManageLinks links={links} c={c} />
      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="users-heading" className="flex min-w-0 flex-[999_1_600px] flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 id="users-heading" className="text-[22px] font-semibold">
              {fill(c.usersTitle, { count: users.length })}
            </h1>
            <SearchForm
              action="/admin"
              query={query}
              label={c.searchLabel}
              placeholder={c.searchPlaceholder}
              searchLabel={c.search}
              clearLabel={c.clear}
            />
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-muted-foreground">{c.noUsers}</p>
          ) : (
            <UsersTable users={shown} roles={roles} myStaffId={profile.staffId} c={c} />
          )}
          <section aria-labelledby="next-heading" className="border border-border bg-surface p-4 text-sm">
            <h2 id="next-heading" className="mb-2 text-base font-semibold">
              {c.nextStepsTitle}
            </h2>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              {c.nextSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </section>
        </section>

        <aside
          aria-labelledby="settings-heading"
          className="flex min-w-0 flex-[1_1_340px] flex-col gap-3 border border-border bg-surface p-4"
        >
          <h2 id="settings-heading" className="text-lg font-semibold">
            {c.settingsTitle}
          </h2>
          <SettingsForm settings={settings} c={c} />
        </aside>
      </div>
    </PageContainer>
  );
}
