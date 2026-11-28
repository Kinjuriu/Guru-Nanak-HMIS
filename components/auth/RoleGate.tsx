import type { ReactNode } from "react";
import { rolesFor, type Segment } from "@/lib/auth/roles";
import { getStaffProfile, requireRole } from "@/lib/auth/session";
import { isDemoEnabled } from "@/lib/demo-role";
import { DemoGuard } from "./DemoGuard";

export async function RoleGate({ segment, children }: { segment: Segment; children: ReactNode }) {
  if (!(await getStaffProfile()) && isDemoEnabled()) {
    return <DemoGuard segment={segment}>{children}</DemoGuard>;
  }
  await requireRole(rolesFor(segment));
  return <>{children}</>;
}
