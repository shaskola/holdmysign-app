"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { REVIEW_DB, REVIEW_UI } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";
import { errorText } from "./error-text";
import type { ReviewStatus } from "./types";

type PhotoKind = "pickup" | "arrival" | "check";
type Props = { slotId: string; kind: PhotoKind; checkId?: string; status?: ReviewStatus; onReported?: () => void };

export function ReviewPhotoActions({ slotId, kind, checkId, status = "pending", onReported }: Props) {
  const [localReview, setLocalReview] = useState<{ source: ReviewStatus; value: ReviewStatus } | null>(null);
  const review = localReview?.source === status ? localReview.value : status;
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const decide = async (decision: "approve" | "reject", pNote: string | null = null) => {
    setBusy(true);
    try {
      const { error } = await createClient().rpc(REVIEW_DB.reviewPhoto, {
        p_slot_id: slotId, p_kind: kind, p_check_id: checkId ?? null, p_decision: decision, p_note: pNote,
      });
      if (error) { toast.error(errorText(error)); return; }
      setLocalReview({ source: status, value: decision === "approve" ? "approved" : "rejected" });
      setRejectOpen(false);
      toast.success(decision === "approve" ? REVIEW_UI.approvedBadge : REVIEW_UI.rejectedBadge);
    } catch (error) { toast.error(errorText(error)); }
    finally { setBusy(false); }
  };

  const report = async () => {
    setBusy(true);
    try {
      const { error } = await createClient().rpc(REVIEW_DB.reportSlot, { p_slot_id: slotId, p_reason: `Foto ${kind} reportada` });
      if (error) { toast.error(errorText(error)); return; }
      setLocalReview({ source: status, value: "reported" }); setReportOpen(false); onReported?.();
      toast.success(REVIEW_UI.reportedBadge);
    } catch (error) { toast.error(errorText(error)); }
    finally { setBusy(false); }
  };

  if (review !== "pending") {
    const badge = review === "approved" ? REVIEW_UI.approvedBadge : review === "rejected" ? REVIEW_UI.rejectedBadge : REVIEW_UI.reportedBadge;
    return <p className="chip mt-3 w-fit text-xs">{badge}</p>;
  }
  return <div className="mt-3 flex flex-wrap gap-2">
    <button className="btn-secondary px-3 py-2 text-xs" disabled={busy} onClick={() => void decide("approve")}>{REVIEW_UI.approve}</button>
    <button className="btn-secondary px-3 py-2 text-xs" disabled={busy} onClick={() => setRejectOpen(true)}>{REVIEW_UI.reject}</button>
    <button className="btn-secondary px-3 py-2 text-xs" disabled={busy} onClick={() => setReportOpen(true)}>{REVIEW_UI.report}</button>
    <Sheet open={rejectOpen} onOpenChange={setRejectOpen}>
      <SheetContent side="bottom" className="mx-auto max-w-lg rounded-t-xl border-3 border-ink bg-paper p-4 text-ink">
        <SheetHeader><SheetTitle>{REVIEW_UI.reject}</SheetTitle><SheetDescription>Indica el motivo si quieres orientar al cartelero.</SheetDescription></SheetHeader>
        <label className="flex flex-col gap-2 px-4 text-sm font-semibold">{REVIEW_UI.rejectReasonLabel}<textarea className="field min-h-24" value={note} onChange={(event) => setNote(event.target.value)} /></label>
        <SheetFooter><button className="btn-primary" disabled={busy} onClick={() => void decide("reject", note.trim() || null)}>{REVIEW_UI.reject}</button></SheetFooter>
      </SheetContent>
    </Sheet>
    <Dialog open={reportOpen} onOpenChange={setReportOpen}>
      <DialogContent className="border-3 border-ink bg-paper text-ink">
        <DialogHeader><DialogTitle>{REVIEW_UI.report}</DialogTitle><DialogDescription>Al confirmar, se reportará la foto y se cancelará el puesto.</DialogDescription></DialogHeader>
        <DialogFooter><button className="btn-primary" disabled={busy} onClick={() => void report()}>{REVIEW_UI.reportConfirm}</button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}

export function CancelAction({ label, rpc, idKey, id, onCancelled }: { label: string; rpc: string; idKey: "p_slot_id" | "p_order_id"; id: string; onCancelled: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    setBusy(true);
    try {
      const { error } = await createClient().rpc(rpc, { [idKey]: id });
      if (error) { toast.error(errorText(error)); return; }
      setOpen(false); onCancelled(); toast.success("Pedido actualizado.");
    } catch (error) { toast.error(errorText(error)); }
    finally { setBusy(false); }
  };
  return <>
    <button className="btn-secondary w-fit px-3 py-2 text-sm" onClick={() => setOpen(true)}>{label}</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="border-3 border-ink bg-paper text-ink">
        <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>Esta acción cerrará el puesto correspondiente.</DialogDescription></DialogHeader>
        <DialogFooter><button className="btn-primary" disabled={busy} onClick={() => void cancel()}>Confirmar</button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
