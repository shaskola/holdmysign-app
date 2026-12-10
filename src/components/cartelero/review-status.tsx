"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { REVIEW_UI, ROUTES, DB } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";

type Props = { slotId: string; status: string; cancelReason?: string | null; reviewNote?: string | null; rejected?: boolean };

export function ReviewStatus({ slotId, status: initialStatus, cancelReason: initialReason, reviewNote: initialNote, rejected = false }: Props) {
  const [status, setStatus] = useState(initialStatus);
  const [cancelReason, setCancelReason] = useState(initialReason ?? null);
  const [reviewNote, setReviewNote] = useState(initialNote ?? null);
  const [hasRejectedPhoto, setHasRejectedPhoto] = useState(rejected);
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`holder-review:${slotId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: DB.tables.orderSlots, filter: `id=eq.${slotId}` }, (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        const row = payload.new;
        const next = row as { status?: string; cancel_reason?: string | null; pickup_review_status?: string | null; pickup_review_note?: string | null; arrival_review_status?: string | null; arrival_review_note?: string | null };
        if (next.status) setStatus(next.status);
        setCancelReason(next.cancel_reason ?? null);
        setReviewNote(next.pickup_review_note ?? next.arrival_review_note ?? null);
        setHasRejectedPhoto(next.pickup_review_status === "rejected" || next.arrival_review_status === "rejected");
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [slotId]);

  if (cancelReason === "reported" || status === "failed" && cancelReason === "reported") return (
    <section className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-kraft px-5 text-center text-ink">
      <p className="card-cardboard max-w-sm p-5 text-xl font-bold">{REVIEW_UI.holderReported}</p>
      <Link className="btn-primary" href={ROUTES.holder}>Volver a la lista</Link>
    </section>
  );
  if (status === "cancelled") return (
    <section className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-kraft px-5 text-center text-ink">
      <p className="card-cardboard max-w-sm p-5 text-xl font-bold">{REVIEW_UI.holderCancelled}</p>
      <Link className="btn-primary" href={ROUTES.holder}>Volver a la lista</Link>
    </section>
  );
  if (hasRejectedPhoto || status === "accepted" && reviewNote) return <p className="card-cardboard border-target p-4 font-bold">{REVIEW_UI.holderRejected(reviewNote ?? undefined)}</p>;
  return null;
}
