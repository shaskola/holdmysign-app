"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/app/brand";
import { MyOrdersLink } from "@/components/app/my-orders-link";
import { SignOutButton } from "@/components/app/sign-out-button";
import { DB, friendlyError, PLACES, REVIEW_DB, REVIEW_UI, RULES, TEST_IDS, UI } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { DevTools } from "./dev-tools";
import { LiveMap } from "./live-map";
import { Polaroid, time } from "./polaroid";
import { CancelAction, ReviewPhotoActions } from "./review-actions";
import type { Check, Order, Pos, Slot, SlotStatus } from "./types";

const STEP_OF: Record<SlotStatus, number> = { open: 0, accepted: 1, picked_up: 2, on_site: 3, done: 4, failed: 0, cancelled: 0 };
const STATUS_TOAST: Partial<Record<SlotStatus, string>> = {
  accepted: "aceptó el puesto",
  picked_up: "recogió el cartel",
  on_site: "llegó al lugar",
  done: "terminó su turno",
  failed: "no cumplió el puesto",
};
const CHECK_TEXT = { pending: "Pendiente", passed: "Cumplido", missed: "Perdido" } as const;

/** Seguimiento en vivo de un pedido: cambios de la base y posición por broadcast, sin recargar. */
export function Tracker({ orderId }: { orderId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [order, setOrder] = useState<Order | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [positions, setPositions] = useState<Record<string, Pos>>({});
  const [error, setError] = useState<string | null>(null);
  const prevStatus = useRef<Record<string, SlotStatus>>({});

  const load = useCallback(async () => {
    const [o, s] = await Promise.all([
      supabase.from(DB.tables.orders).select("*").eq("id", orderId).single(),
      supabase.from(DB.tables.orderSlots).select("*").eq("order_id", orderId).order("created_at"),
    ]);
    if (o.error) return setError(friendlyError(o.error));
    if (s.error) return setError(friendlyError(s.error));
    setOrder(o.data as Order);
    const list = (s.data ?? []) as Slot[];
    setSlots(list);
    if (list.length) {
      const c = await supabase
        .from(DB.tables.slotChecks)
        .select("*")
        .in("slot_id", list.map((x) => x.id))
        .order("created_at");
      if (c.error) setError(friendlyError(c.error));
      else setChecks((c.data ?? []) as Check[]);
    }
  }, [supabase, orderId]);

  useEffect(() => {
    // Carga inicial de datos externos (Supabase); los cambios llegan por realtime.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const db = supabase
      .channel(`order-db:${orderId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: DB.tables.orderSlots, filter: `order_id=eq.${orderId}` }, (p: RealtimePostgresChangesPayload<Slot>) => {
        const row = p.new as Slot;
        if (!row?.id) return;
        setSlots((prev) => {
          const i = prev.findIndex((x) => x.id === row.id);
          if (i === -1) return [...prev, row];
          const next = [...prev];
          next[i] = { ...next[i], ...row };
          return next;
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: DB.tables.slotChecks }, (p: RealtimePostgresChangesPayload<Check>) => {
        const row = p.new as Check;
        if (!row?.id) return;
        setChecks((prev) => {
          const i = prev.findIndex((x) => x.id === row.id);
          if (i === -1) return [...prev, row];
          const next = [...prev];
          next[i] = { ...next[i], ...row };
          return next;
        });
      })
      .subscribe();
    const live = supabase
      .channel(DB.realtime.liveLocationChannel(orderId))
      .on("broadcast", { event: "pos" }, ({ payload }: { payload: unknown }) => {
        const { slot_id, lat, lng } = payload as { slot_id: string; lat: number; lng: number };
        if (slot_id && Number.isFinite(lat) && Number.isFinite(lng))
          setPositions((prev) => ({ ...prev, [slot_id]: { lat, lng, at: Date.now() } }));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(db);
      supabase.removeChannel(live);
    };
  }, [supabase, orderId, load]);

  // Toast por cada avance de un cartelero.
  useEffect(() => {
    slots.forEach((s, i) => {
      const before = prevStatus.current[s.id];
      if (before && before !== s.status && STATUS_TOAST[s.status] && (s.status === "failed" || s.status === "cancelled" || (STEP_OF[s.status] ?? 0) >= (STEP_OF[before] ?? 0))) {
        const who = s.holder_name || `Cartelero ${i + 1}`;
        if (s.status === "failed") toast.error(`${who} ${STATUS_TOAST[s.status]}`);
        else toast.success(`${who} ${STATUS_TOAST[s.status]}`);
      }
      prevStatus.current[s.id] = s.status;
    });
  }, [slots]);

  const total = slots.length;
  const onSite = slots.filter((s) => s.status === "on_site" || s.status === "done").length;
  const anyTaken = slots.some((s) => s.status !== "open");
  const title = total > 0 && onSite === total ? UI.trackAllOnSite : anyTaken ? UI.trackOnTheWay : UI.trackSearching;
  const myChecks = (slotId: string) => checks.filter((c) => c.slot_id === slotId);
  const center = {
    lat: order?.lat ?? PLACES.cafeAlmagro.lat,
    lng: order?.lng ?? PLACES.cafeAlmagro.lng,
  };

  if (error)
    return (
      <main className="app-column flex flex-col gap-4 px-4 py-8">
        <Brand />
        <p className="card-cardboard p-4">No pudimos cargar tu pedido: {error}</p>
      </main>
    );

  return (
    <main className="app-column flex flex-col gap-4 px-4 py-6">
      <div className="flex items-center justify-between gap-2"><Brand /><span className="flex gap-2"><MyOrdersLink /><SignOutButton /></span></div>
      <header className="flex flex-col gap-1">
        <h1 data-testid={TEST_IDS.trackTitle} className="font-display text-3xl leading-tight">
          {title}
        </h1>
        {anyTaken && title !== UI.trackAllOnSite && (
          <p className="font-semibold">{UI.trackOnSiteCount(onSite, total)}</p>
        )}
        {order?.message && (
          <p className="mt-2 w-fit rotate-[-1deg] border-[3px] border-ink bg-sign px-4 py-2 font-marker text-xl shadow-hard-sm">
            {order.message}
          </p>
        )}
      </header>

      <LiveMap center={center} radius={order?.radius_m ?? RULES.radii.block} positions={positions} />

      <ol className="flex flex-col gap-4">
        {slots.map((s, i) => {
          const step = STEP_OF[s.status];
          const missed = myChecks(s.id).filter((c) => c.status === "missed").length;
          const penalty = s.penalty_pct ?? (missed ? RULES.penaltyFirstMiss * 100 * Math.min(missed, 4) : 0);
          return (
            <li key={s.id} data-testid={TEST_IDS.slotRow(i)} className="card-cardboard flex flex-col gap-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-lg">{s.holder_name || `Cartelero ${i + 1}`}</span>
                <span data-testid={TEST_IDS.slotStatus(i)} data-status={s.status} className="chip">
                  {s.status === "open" ? "Buscando…" : s.status === "failed" ? "Incumplido" : s.status === "cancelled" ? "Cancelado" : UI.slotSteps[Math.max(step - 1, 0)]}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1" aria-hidden>
                {UI.slotSteps.map((label, k) => (
                  <div key={label} className="flex flex-col gap-1">
                    <div className={`h-2 rounded-full border-2 border-ink ${k < step ? "bg-verified" : "bg-paper"}`} />
                    <span className="text-[11px] leading-tight">{label}</span>
                  </div>
                ))}
              </div>
              {penalty > 0 && (
                <p data-testid={TEST_IDS.penalty} className="text-sm font-bold text-target">
                  Penalización: {Math.round(penalty)} %
                </p>
              )}
              {(s.pickup_photo_path || s.arrival_photo_path) && (
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {s.pickup_photo_path && <div><Polaroid path={s.pickup_photo_path} label="Recogido" at={s.picked_up_at} kind="pickup" review={s.pickup_review_status ?? undefined} /><ReviewPhotoActions slotId={s.id} kind="pickup" status={s.pickup_review_status ?? undefined} onReported={() => setSlots((prev) => prev.map((slot) => slot.id === s.id ? { ...slot, status: "failed", cancel_reason: "reported" } : slot))} /></div>}
                  {s.arrival_photo_path && (
                    <div><Polaroid path={s.arrival_photo_path} label="En el lugar" distance={s.arrival_distance_m} at={s.on_site_at} kind="arrival" review={s.arrival_review_status ?? undefined} /><ReviewPhotoActions slotId={s.id} kind="arrival" status={s.arrival_review_status ?? undefined} onReported={() => setSlots((prev) => prev.map((slot) => slot.id === s.id ? { ...slot, status: "failed", cancel_reason: "reported" } : slot))} /></div>
                  )}
                </div>
              )}
              {myChecks(s.id).length > 0 && (
                <div className="flex flex-col gap-2">
                  <h2 className="font-display text-sm">{UI.checkTitle}</h2>
                  <ul className="flex flex-col gap-1">
                    {myChecks(s.id).map((c) => (
                      <li key={c.id} data-testid={TEST_IDS.checkRow} data-status={c.status} className="flex justify-between text-sm">
                        <span>{time(c.due_at ?? c.created_at)}</span>
                        <span className={c.status === "missed" ? "font-bold text-target" : c.status === "passed" ? "font-bold text-verified" : ""}>
                          {CHECK_TEXT[c.status]}
                          {c.distance_m != null && c.status === "passed" ? ` · a ${Math.round(c.distance_m)} m` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex gap-3 overflow-x-auto pb-1">
                    {myChecks(s.id)
                      .filter((c) => c.photo_path)
                      .map((c) => (
                        <div key={c.id}><Polaroid path={c.photo_path!} label="Control" distance={c.distance_m} at={c.submitted_at} kind="check" review={c.review_status ?? undefined} /><ReviewPhotoActions slotId={s.id} kind="check" checkId={c.id} status={c.review_status ?? undefined} onReported={() => setSlots((prev) => prev.map((slot) => slot.id === s.id ? { ...slot, status: "failed", cancel_reason: "reported" } : slot))} /></div>
                      ))}
                  </div>
                </div>
              )}
              {!["done", "failed", "cancelled"].includes(s.status) && <CancelAction label={REVIEW_UI.cancelSlot} rpc={REVIEW_DB.cancelSlot} idKey="p_slot_id" id={s.id} onCancelled={() => setSlots((prev) => prev.map((slot) => slot.id === s.id ? { ...slot, status: "cancelled", cancel_reason: "client_cancelled" } : slot))} />}
            </li>
          );
        })}
      </ol>
      {order && slots.some((s) => ["open", "accepted", "picked_up", "on_site"].includes(s.status)) && <CancelAction label={REVIEW_UI.cancelOrder} rpc={REVIEW_DB.cancelOrder} idKey="p_order_id" id={order.id} onCancelled={() => setSlots((prev) => prev.map((slot) => ["open", "accepted", "picked_up", "on_site"].includes(slot.status) ? { ...slot, status: "cancelled", cancel_reason: "client_cancelled" } : slot))} />}
      <DevTools orderId={orderId} slots={slots} />
    </main>
  );
}
