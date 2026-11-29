import type { Role, StaffUser } from "@/app/admin/queries";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Copy } from "./copy";
import { RoleSelect } from "./RoleSelect";

export function UsersTable({
  users,
  roles,
  myStaffId,
  showCadre = false,
  c,
}: {
  users: StaffUser[];
  roles: Role[];
  myStaffId: string;
  showCadre?: boolean;
  c: Copy;
}) {
  const options = roles.map((r) => ({ id: r.id, label: c.roleNames[r.name] ?? r.name }));
  const roleLabel = (id: string) => options.find((o) => o.id === id)?.label ?? "";
  return (
    <Table className="min-w-[620px]">
      <TableHeader>
        <TableRow>
          <TableHead>{c.name}</TableHead>
          <TableHead>{c.role}</TableHead>
          {showCadre && <TableHead>{c.cadreCol}</TableHead>}
          <TableHead>{c.department}</TableHead>
          <TableHead>{c.type}</TableHead>
          <TableHead>{c.status}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((u) => (
          <TableRow key={u.id}>
            <TableCell className="font-semibold">{u.fullName}</TableCell>
            <TableCell className="py-2">
              {u.id === myStaffId ? (
                <span title={c.ownRole}>
                  {roleLabel(u.roleId)} <span className="text-muted-foreground">({c.you})</span>
                </span>
              ) : (
                <RoleSelect staffId={u.id} name={u.fullName} roleId={u.roleId} roles={options} c={c} />
              )}
            </TableCell>
            {showCadre && <TableCell>{c.cadres[u.cadre] ?? u.cadre}</TableCell>}
            <TableCell>{u.department ?? ""}</TableCell>
            <TableCell>{u.employmentType === "locum" ? c.locum : c.regular}</TableCell>
            <TableCell className={u.active ? undefined : "text-muted-foreground"}>
              {u.active ? c.active : c.deactivated}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
