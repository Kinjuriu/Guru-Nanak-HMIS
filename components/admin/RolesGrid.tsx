import { PERMISSION_KEYS, type Role } from "@/app/admin/queries";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Copy } from "./copy";

// "edit_own_ward" reads as "edit" in the short inheritance line.
const verb = (level: string) => (level.startsWith("edit") ? "edit" : level.startsWith("view") ? "view" : "none");

// "Nurse + roster edit": the parent roles, plus what this role changes on top of them.
function inheritance(role: Role, roles: Role[], c: Copy): string | null {
  if (role.inherits.length === 0) return null;
  const parents = role.inherits.map((name) => roles.find((r) => r.name === name)).filter((r): r is Role => !!r);
  const extras = PERMISSION_KEYS.filter((k) =>
    parents.every((p) => (p.permissions[k] ?? "none") !== (role.permissions[k] ?? "none"))
  ).map((k) => `${c.shortColumns[k]} ${c.shortLevels[verb(role.permissions[k] ?? "none")]}`);
  const base = role.inherits.map((name) => c.roleNames[name] ?? name).join(" + ");
  return extras.length > 0 ? `${base} + ${extras.join(", ")}` : base;
}

export function RolesGrid({ roles, c }: { roles: Role[]; c: Copy }) {
  return (
    <Table className="min-w-[620px]">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">{c.role}</TableHead>
          {PERMISSION_KEYS.map((k) => (
            <TableHead key={k} scope="col">
              {c.columns[k]}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {roles.map((r) => {
          const line = inheritance(r, roles, c);
          return (
            <TableRow key={r.id}>
              <th scope="row" className="p-3 text-left align-middle font-semibold">
                {c.roleNames[r.name] ?? r.name}
                {line && <span className="block text-xs font-normal text-muted-foreground">{line}</span>}
              </th>
              {PERMISSION_KEYS.map((k) => {
                const level = r.permissions[k] ?? "none";
                return (
                  <TableCell key={k} className={level === "none" ? "text-muted-foreground" : undefined}>
                    {c.levels[level] ?? level}
                  </TableCell>
                );
              })}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
