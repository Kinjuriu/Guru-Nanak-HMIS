"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { canAccess, homeForRole, type Segment } from "@/lib/auth/roles";
import { useDemoRole } from "./useDemoRole";

export function DemoGuard({ segment, children }: { segment: Segment; children: ReactNode }) {
  const router = useRouter();
  const { role, ready } = useDemoRole();
  const allowed = ready && canAccess(role, segment);

  useEffect(() => {
    if (!ready || allowed) return;
    router.replace(role ? homeForRole(role) : "/login");
  }, [ready, allowed, role, router]);

  return allowed ? <>{children}</> : null;
}
