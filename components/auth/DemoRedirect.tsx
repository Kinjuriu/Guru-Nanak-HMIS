"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { homeForRole } from "@/lib/auth/roles";
import { useDemoRole } from "./useDemoRole";

export function DemoRedirect() {
  const router = useRouter();
  const { role, ready } = useDemoRole();

  useEffect(() => {
    if (ready) router.replace(role ? homeForRole(role) : "/login");
  }, [ready, role, router]);

  return null;
}
