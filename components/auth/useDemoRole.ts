"use client";

import { useSyncExternalStore } from "react";
import { readDemoRole, subscribeDemoRole, type DemoRole } from "@/lib/demo-role";

const noopSubscribe = () => () => {};

// `ready` is false on the server and during hydration, so callers do not act
// on a role they could not have read yet.
export function useDemoRole(): { role: DemoRole | null; ready: boolean } {
  const role = useSyncExternalStore(subscribeDemoRole, readDemoRole, () => null);
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return { role, ready };
}
