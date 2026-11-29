"use client";

import { useActionState, useState } from "react";
import { changeRole, type AdminState } from "@/app/admin/actions";
import { ErrorAlert } from "@/components/front-desk/ErrorAlert";
import { Button } from "@/components/ui/button";
import { fill, type Copy } from "./copy";

export function RoleSelect({
  staffId,
  name,
  roleId,
  roles,
  c,
}: {
  staffId: string;
  name: string;
  roleId: string;
  roles: { id: string; label: string }[];
  c: Copy;
}) {
  const [state, action, pending] = useActionState<AdminState, FormData>(changeRole, undefined);
  const [value, setValue] = useState(roleId);
  const error = !pending && state && "error" in state ? state.error : undefined;
  const saved = !pending && state && "ok" in state && state.ok === "saved" && value === roleId;
  const errorId = `role-error-${staffId}`;
  const label = roles.find((r) => r.id === roleId)?.label ?? "";
  return (
    <form action={action} className="flex flex-col items-start gap-1.5">
      <input type="hidden" name="staff" value={staffId} />
      <div className="flex flex-wrap items-center gap-2">
        <select
          name="role"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label={fill(c.roleFor, { name })}
          aria-describedby={error ? errorId : undefined}
          className="h-11 border border-input bg-surface px-2 text-sm pointer-fine:h-9"
        >
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        {value !== roleId && (
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? c.pending : c.saveRole}
          </Button>
        )}
      </div>
      {error && <ErrorAlert id={errorId} message={c.errors[error]} />}
      {saved && (
        <p role="status" className="text-[13px] text-success">
          {fill(c.roleSaved, { name, role: label })}
        </p>
      )}
    </form>
  );
}
