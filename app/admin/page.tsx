import { getLocale } from "next-intl/server";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { copyFor, fill } from "@/components/admin/copy";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { UsersTable } from "@/components/admin/UsersTable";
import { inputClass } from "@/components/front-desk/styles";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { getStaffProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { loadRoles, loadSettings, loadUsers } from "./queries";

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
  const [users, roles, settings] = await Promise.all([loadUsers(supabase), loadRoles(supabase), loadSettings(supabase)]);
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, 80);
  const shown = query ? users.filter((u) => u.fullName.toLowerCase().includes(query.toLowerCase())) : users;

  return (
    <PageContainer>
      <AdminTabs current="users" c={c} />
      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="users-heading" className="flex min-w-0 flex-[999_1_600px] flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 id="users-heading" className="text-[22px] font-semibold">
              {fill(c.usersTitle, { count: users.length })}
            </h1>
            <form role="search" method="get" className="flex flex-wrap items-center gap-2">
              <label htmlFor="user-search" className="sr-only">
                {c.searchLabel}
              </label>
              <input
                id="user-search"
                name="q"
                type="search"
                defaultValue={query}
                placeholder={c.searchPlaceholder}
                className={`${inputClass} w-52 text-sm`}
              />
              <Button type="submit" variant="outline">
                {c.search}
              </Button>
              {query && (
                <a href="/admin" className="text-sm">
                  {c.clear}
                </a>
              )}
            </form>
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
