"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DEV_DB, DEV_UI, friendlyError } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import type { Slot } from "./types";

export function DevTools({ orderId, slots }: { orderId: string; slots: Slot[] }) {
  const supabase = useMemo(() => createClient(), []);
  const [isDev, setIsDev] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.rpc(DEV_DB.isDev).then((result: { data: unknown; error: unknown }) => {
      if (active && !result.error) setIsDev(result.data === true);
    }, () => {
      // dev_is_dev puede no existir en este entorno: el panel queda oculto a propósito (sólo para el dueño).
      if (active) setIsDev(false);
    });
    return () => { active = false; };
  }, [supabase]);

  const selectedSlot = slots.find((slot) => slot.id === selectedSlotId)
    ?? slots.find((slot) => slot.status !== "done" && slot.status !== "failed")
    ?? slots[0];

  async function runAction(
    rpc: string,
    args: Record<string, string | number | boolean>,
    successMessage: string,
  ) {
    if (busy) return false;
    setBusy(true);
    try {
      const { error } = await supabase.rpc(rpc, args);
      if (error) {
        toast.error(friendlyError(error));
        return false;
      }
      toast.success(successMessage);
      return true;
    } catch (err) {
      toast.error(friendlyError(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggleDemo(enabled: boolean) {
    if (busy) return;
    const succeeded = await runAction(DEV_DB.makeDemo, { p_order_id: orderId, p_demo: enabled }, enabled ? "Controles cada minuto activados." : "Controles cada minuto desactivados.");
    if (succeeded) setIsDemo(enabled);
  }

  if (!isDev) return null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={DEV_UI.panelTitle}
        className="fixed bottom-6 right-6 z-40 grid size-12 place-items-center rounded-full border-[3px] border-ink bg-paper text-xl shadow-hard"
      >
        🛠
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto border-ink bg-paper pb-[max(1rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="pr-12">
          <SheetTitle>{DEV_UI.panelTitle}</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          {slots.length > 1 && (
            <div className="flex flex-wrap gap-2" aria-label="Seleccionar puesto">
              {slots.map((slot, index) => (
                <button
                  key={slot.id}
                  type="button"
                  className={selectedSlot?.id === slot.id ? "chip-on" : "chip"}
                  aria-pressed={selectedSlot?.id === slot.id}
                  onClick={() => setSelectedSlotId(slot.id)}
                >
                  Cartelero {index + 1}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button type="button" className="btn-secondary" disabled={busy || !selectedSlot} onClick={() => selectedSlot && void runAction(DEV_DB.triggerCheck, { p_slot_id: selectedSlot.id }, "Control iniciado.")}>
              {DEV_UI.triggerCheck}
            </button>
            <button type="button" className="btn-secondary" disabled={busy || !selectedSlot} onClick={() => selectedSlot && void runAction(DEV_DB.expireCheck, { p_slot_id: selectedSlot.id }, "Control vencido.")}>
              {DEV_UI.expireCheck}
            </button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void runAction(DEV_DB.advance, { p_order_id: orderId, p_minutes: 10 }, "Tiempo adelantado 10 min.")}>
              {DEV_UI.advance(10)}
            </button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void runAction(DEV_DB.advance, { p_order_id: orderId, p_minutes: 30 }, "Tiempo adelantado 30 min.")}>
              {DEV_UI.advance(30)}
            </button>
          </div>

          <label className="flex items-center justify-between gap-4 rounded-xl border-2 border-ink p-3 font-semibold">
            <span>{DEV_UI.makeDemo}</span>
            <Switch checked={isDemo} disabled={busy} onCheckedChange={(checked) => void toggleDemo(checked)} aria-label={DEV_UI.makeDemo} />
          </label>

          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void runAction(DEV_DB.skipPrint, { p_order_id: orderId }, "El cartel quedó marcado como impreso.")}>
            {DEV_UI.skipPrint}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
