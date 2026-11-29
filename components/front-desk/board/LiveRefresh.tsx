"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Realtime makes changes appear within a second; the 30-second refresh keeps the
// board current even when the table is not published to Realtime.
export function LiveRefresh({ note }: { note: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let pending: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(pending);
      pending = setTimeout(() => router.refresh(), 1000);
    };
    const channel = supabase
      .channel("front-desk-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "booking_requests" }, refresh)
      .subscribe();
    const interval = setInterval(() => router.refresh(), 30_000);
    return () => {
      clearTimeout(pending);
      clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [router]);
  return <p className="text-[13px] text-muted-foreground">{note}</p>;
}
