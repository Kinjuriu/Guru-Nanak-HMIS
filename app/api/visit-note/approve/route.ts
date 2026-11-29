import { NextResponse } from "next/server";
import { isUuid } from "@/lib/front-desk/ids";
import { createClient } from "@/lib/supabase/server";
import { APPROVE_REFUSALS, SECTIONS, type ApproveBody } from "@/components/notes/note";
import { logFailure, refuseNonClinician } from "../_lib/route-helpers";

const ORDER_KINDS = ["lab", "imaging", "prescription", "follow_up"];

const text = (value: unknown, max = 4000) => typeof value === "string" && value.length <= max;

function parse(body: unknown): ApproveBody | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (!isUuid(b.visitId as string)) return null;
  if (b.noteId !== null && !isUuid(b.noteId as string)) return null;
  const final = b.final as Record<string, unknown> | null;
  if (typeof final !== "object" || final === null || !SECTIONS.every((s) => text(final[s]))) return null;
  if (!Array.isArray(b.orders) || b.orders.length > 20) return null;
  const orders = b.orders as { kind: unknown; detail: unknown }[];
  if (!orders.every((o) => ORDER_KINDS.includes(o?.kind as string) && text(o.detail, 500) && (o.detail as string).trim())) {
    return null;
  }
  const adm = b.admission as Record<string, unknown> | null;
  if (adm !== null && (typeof adm !== "object" || !isUuid(adm.wardId as string) || !isUuid(adm.bedId as string) || !text(adm.reason, 500))) {
    return null;
  }
  return {
    visitId: b.visitId as string,
    noteId: b.noteId as string | null,
    final: Object.fromEntries(SECTIONS.map((s) => [s, (final[s] as string).trim()])) as ApproveBody["final"],
    orders: orders.map((o) => ({ kind: o.kind as string, detail: (o.detail as string).trim() })),
    admission: adm as ApproveBody["admission"],
  };
}

// POST /api/visit-note/approve  JSON ApproveBody
// Saves the final note, ticked orders, admission and audit rows in one transaction
// (approve_note(), migration 006). Returns { noteId } or { error }.
export async function POST(request: Request) {
  const refused = await refuseNonClinician();
  if (refused) return refused;

  const input = parse(await request.json().catch(() => null));
  if (!input) return NextResponse.json({ error: "bad_input" }, { status: 400 });

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("approve_note", {
      p_visit_id: input.visitId,
      p_note_id: input.noteId,
      p_final: input.final,
      p_orders: input.orders,
      p_admission: input.admission && {
        ward_id: input.admission.wardId,
        bed_id: input.admission.bedId,
        reason: input.admission.reason.trim() || "Admitted from visit note",
      },
    });
    if (error) {
      const refusal = APPROVE_REFUSALS.find((r) => r === error.message);
      if (refusal) return NextResponse.json({ error: refusal }, { status: 409 });
      throw new Error(`approve_note failed (${error.code})`);
    }
    return NextResponse.json({ noteId: data as string });
  } catch (error) {
    logFailure("approve", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
