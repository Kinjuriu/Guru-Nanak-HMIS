import { redirect } from "next/navigation";
import { DemoRedirect } from "@/components/auth/DemoRedirect";
import { homeForRole } from "@/lib/auth/roles";
import { getStaffProfile } from "@/lib/auth/session";
import { isDemoEnabled } from "@/lib/demo-role";

export default async function Home() {
  const profile = await getStaffProfile();
  if (profile) redirect(homeForRole(profile.role));
  if (!isDemoEnabled()) redirect("/login");
  return <DemoRedirect />;
}
