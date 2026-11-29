import { requireRole } from "@/lib/auth/session";

// Visit screens (F3, F4) are for clinicians only.
export default async function Layout({ children }: LayoutProps<"/visits">) {
  await requireRole(["doctor", "nurse", "nurse_in_charge"]);
  return <>{children}</>;
}
