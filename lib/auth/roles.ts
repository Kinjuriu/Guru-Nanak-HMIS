export const ROLE_NAMES = [
  "front_desk",
  "doctor",
  "nurse",
  "nurse_in_charge",
  "shift_manager",
  "admin",
] as const;
export type RoleName = (typeof ROLE_NAMES)[number];

export const SEGMENTS = [
  "front-desk",
  "doctor",
  "nurse",
  "shift-manager",
  "admin",
] as const;
export type Segment = (typeof SEGMENTS)[number];

const HOME: Record<RoleName, Segment> = {
  front_desk: "front-desk",
  doctor: "doctor",
  nurse: "nurse",
  nurse_in_charge: "nurse",
  shift_manager: "shift-manager",
  admin: "admin",
};

const ALLOWED: Record<Segment, readonly RoleName[]> = {
  "front-desk": ["front_desk"],
  doctor: ["doctor"],
  nurse: ["nurse", "nurse_in_charge"],
  "shift-manager": ["shift_manager"],
  admin: ["admin"],
};

export function isRoleName(value: unknown): value is RoleName {
  return typeof value === "string" && (ROLE_NAMES as readonly string[]).includes(value);
}

export function homeForRole(role: RoleName): string {
  return `/${HOME[role]}`;
}

export function rolesFor(segment: Segment): readonly RoleName[] {
  return ALLOWED[segment];
}

export function canAccess(role: RoleName | null, segment: Segment): boolean {
  return role !== null && ALLOWED[segment].includes(role);
}
