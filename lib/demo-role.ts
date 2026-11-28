export const DEMO_ROLES = ["front_desk", "doctor", "nurse", "shift_manager", "admin"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

export const DEMO_STORAGE_KEY = "gnrsh.demoRole";

export function isDemoEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_ROLE_SWITCHER === "true";
}

function isDemoRole(value: string): value is DemoRole {
  return (DEMO_ROLES as readonly string[]).includes(value);
}

export function readDemoRole(): DemoRole | null {
  try {
    const value = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (value === null) return null;
    if (isDemoRole(value)) return value;
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Storage can be blocked by the browser; treat that as no demo role.
  }
  return null;
}

const listeners = new Set<() => void>();

export function subscribeDemoRole(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notify() {
  for (const listener of listeners) listener();
}

export function setDemoRole(role: DemoRole): boolean {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, role);
    notify();
    return true;
  } catch {
    return false;
  }
}

export function clearDemoRole(): void {
  try {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
    notify();
  } catch {
    // Nothing stored if storage is blocked.
  }
}
