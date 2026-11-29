import type { PatientListRow } from "@/app/admin/queries";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ageYears } from "@/lib/front-desk/format";
import type { Copy } from "./copy";

const name = (p: PatientListRow) => [p.first_name, p.middle_name, p.last_name].filter(Boolean).join(" ");

export function PatientsTable({ rows, now, c }: { rows: PatientListRow[]; now: Date; c: Copy }) {
  return (
    <Table className="min-w-[760px]">
      <TableHeader>
        <TableRow>
          <TableHead>{c.hospitalNumber}</TableHead>
          <TableHead>{c.name}</TableHead>
          <TableHead>{c.sex}</TableHead>
          <TableHead>{c.age}</TableHead>
          <TableHead>{c.phone}</TableHead>
          <TableHead>{c.languageCol}</TableHead>
          <TableHead>{c.allergiesCol}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((p) => (
          <TableRow key={p.id}>
            <TableCell className="whitespace-nowrap">
              {p.hospital_number}
              {p.source === "migrated" && (
                <span className="block text-xs text-muted-foreground">{c.migrated}</span>
              )}
            </TableCell>
            <TableCell className="font-semibold">{name(p)}</TableCell>
            <TableCell>{p.sex === "F" ? c.sexF : c.sexM}</TableCell>
            <TableCell>{ageYears(p.date_of_birth, now)}</TableCell>
            <TableCell className="whitespace-nowrap">{p.phone ?? ""}</TableCell>
            <TableCell>{p.preferred_language === "sw" ? c.langSw : c.langEn}</TableCell>
            <TableCell className={p.allergies.length > 0 ? "font-semibold text-warning" : "text-muted-foreground"}>
              {p.allergies.length > 0 ? p.allergies.join(", ") : c.noAllergies}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
