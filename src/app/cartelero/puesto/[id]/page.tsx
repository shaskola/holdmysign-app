"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BackHeader } from "@/components/app/back-header";
import { SlotMap } from "@/components/cartelero/slot-map";
import { ReviewStatus } from "@/components/cartelero/review-status";
import { TooFarCard } from "@/components/cartelero/too-far-card";
import { DB, friendlyError, LABELS, PLACES, ROUTES, RULES, UI } from "@/lib/contract";
import { uploadPhoto } from "@/lib/photos";
import { createClient } from "@/lib/supabase/client";

type Props = { params: Promise<{ id: string }> };
type Check = { id: string; slot_id: string; status: string; due_at: string; review_status?: string | null; review_note?: string | null };
type Point = { lat: number; lng: number };
type TooFarAttempt = { distance: number; radius: number; kind: "arrival" | "check"; checkId?: string };

function SlotContent({ slotId }: { slotId: string }) {
  const supabase = createClient();
  const [slot, setSlot] = useState<{ id: string; status: string; order_id: string; cancel_reason?: string | null; pickup_review_status?: string | null; pickup_review_note?: string | null; arrival_review_status?: string | null; arrival_review_note?: string | null } | null>(null);
  const [order, setOrder] = useState<Record<string, unknown> | null>(null);
  const [shop, setShop] = useState<{ name?: string; lat?: number; lng?: number } | null>(null);
  const [checks, setChecks] = useState<Check[]>([]);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [position, setPosition] = useState<Point>(PLACES.cafeAlmagro);
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [demo, setDemo] = useState(false);
  const [tooFarAttempt, setTooFarAttempt] = useState<TooFarAttempt | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const simulationPoint = useRef<Point | null>(null);
  const liveChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lat = Number(order?.lat ?? (order?.location as Point | undefined)?.lat ?? PLACES.cafeAlmagro.lat);
  const lng = Number(order?.lng ?? (order?.location as Point | undefined)?.lng ?? PLACES.cafeAlmagro.lng);
  const radius = Number(order?.radius_m ?? 50);

  const load = useCallback(async () => {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) { toast.error(friendlyError(userError)); return; }
    if (user) {
      const { data: holderStatus, error: statusError } = await supabase.from(DB.tables.holderStatus).select("notifications_enabled").eq("holder_id", user.id).maybeSingle();
      if (statusError) toast.error(friendlyError(statusError)); else setPushEnabled(Boolean(holderStatus?.notifications_enabled));
    }
    const { data: slotData, error } = await supabase.from(DB.tables.orderSlots).select("id, status, order_id, pickup_review_status, pickup_review_note, arrival_review_status, arrival_review_note, cancel_reason").eq("id", slotId).maybeSingle();
    if (error) { toast.error(friendlyError(error)); return; }
    if (!slotData) {
      // Puesto libre: la base sólo deja verlo por nearby_orders hasta aceptarlo (RLS).
      const { data: rows, error: nearbyError } = await supabase.rpc(DB.rpc.nearbyOrders, { p_lat: PLACES.cafeAlmagro.lat, p_lng: PLACES.cafeAlmagro.lng });
      if (nearbyError) { toast.error(friendlyError(nearbyError)); return; }
      const row = ((rows ?? []) as Array<Record<string, unknown>>).find((r) => r.slot_id === slotId);
      if (!row) { toast.error(UI.slotTaken); return; }
      setSlot({ id: slotId, status: "open", order_id: String(row.order_id) });
      setOrder(row);
      if (row.print_shop_name) setShop({ name: String(row.print_shop_name), lat: Number(row.print_shop_lat), lng: Number(row.print_shop_lng) });
      return;
    }
    setSlot(slotData);
    const { data: orderData, error: orderError } = await supabase.from(DB.tables.orders).select("lat, lng, location, radius_m, stand_hint, message, start_at, hours, offer_per_hour, print_shop_id").eq("id", slotData.order_id).single();
    if (orderError) { toast.error(friendlyError(orderError)); return; }
    setOrder(orderData);
    if (orderData.print_shop_id) {
      const { data: shopData, error: shopError } = await supabase.from(DB.tables.printShops).select("name, lat, lng").eq("id", orderData.print_shop_id).maybeSingle();
      if (shopError) toast.error(friendlyError(shopError)); else setShop(shopData);
    }
    if (slotData.status === "on_site") {
      const { data: checkData, error: checkError } = await supabase.from(DB.tables.slotChecks).select("id, slot_id, status, due_at, review_status, review_note").eq("slot_id", slotId).eq("status", "pending").order("due_at", { ascending: true });
      if (checkError) toast.error(friendlyError(checkError)); else setChecks(checkData || []);
    }
  }, [slotId, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
      setDemo(new URLSearchParams(window.location.search).get("demo") === "1");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (!slot || !["accepted", "picked_up"].includes(slot.status)) return;
    const channel = supabase.channel(DB.realtime.liveLocationChannel(slot.order_id));
    channel.subscribe((status: string, error: Error | null) => {
      if (error) toast.error(friendlyError(error));
      if (status === "SUBSCRIBED") liveChannel.current = channel;
    });
    const send = (point: Point) => {
      simulationPoint.current = point;
      setPosition(point);
      void channel.send({ type: "broadcast", event: "pos", payload: { slot_id: slot.id, lat: point.lat, lng: point.lng } }).then((result: { error: Error | null }) => { if (result.error) toast.error(friendlyError(result.error)); });
    };
    const watch = navigator.geolocation?.watchPosition(({ coords }) => send({ lat: coords.latitude, lng: coords.longitude }), (error) => toast.error(friendlyError(error)), { enableHighAccuracy: true });
    const timer = window.setInterval(() => {
      if (simulationPoint.current) send(simulationPoint.current);
    }, RULES.liveLocationEverySec * 1000);
    return () => { if (watch !== undefined) navigator.geolocation.clearWatch(watch); window.clearInterval(timer); liveChannel.current = null; void supabase.removeChannel(channel); };
  }, [slot, supabase]);
  useEffect(() => {
    if (!slot || slot.status !== "on_site") return;
    const channel = supabase.channel(`slot-checks:${slot.id}`).on("postgres_changes", { event: "*", schema: "public", table: DB.tables.slotChecks, filter: `slot_id=eq.${slot.id}` }, () => void load()).subscribe((status: string, error: Error | null) => { if (error) toast.error(friendlyError(error)); if (status === "CHANNEL_ERROR") toast.error("No se pudo actualizar la foto de control."); });
    return () => { void supabase.removeChannel(channel); };
  }, [slot, supabase, load]);
  useEffect(() => {
    const next = checks[0];
    if (!next) return;
    const tick = () => setRemaining(Math.max(0, Math.ceil((new Date(next.due_at).getTime() - Date.now()) / 1000)));
    tick(); const timer = window.setInterval(tick, 1000); return () => window.clearInterval(timer);
  }, [checks]);

  const getCurrentPosition = () => new Promise<Point>((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("GPS_UNAVAILABLE")); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }), reject, { enableHighAccuracy: true, timeout: 10000 });
  });
  const runRpc = async (rpc: string, args: Record<string, unknown>, attempt?: Pick<TooFarAttempt, "kind" | "checkId">) => {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc(rpc, args);
      if (error) { await load(); toast.error(friendlyError(error)); return; }
      if (rpc === DB.rpc.confirmArrival || rpc === DB.rpc.submitCheck) {
        const result = Array.isArray(data) ? data[0] : data;
        if (result && !result.ok) {
          const distance = Number(result.distance_m);
          const radius = Number(result.radius_m);
          setTooFarAttempt({ distance, radius, kind: attempt?.kind ?? "arrival", checkId: attempt?.checkId });
          await load(); toast.error(UI.tooFar(distance, radius)); return;
        }
      }
      setTooFarAttempt(null);
      toast.success("Listo."); await load();
    } catch (error) { toast.error(friendlyError(error)); }
    finally { setBusy(false); }
  };
  const takePhoto = async (kind: "pickup" | "arrival" | "check", checkId?: string) => {
    const file = inputRef.current?.files?.[0];
    if (!file || !slot) { toast.error("Toma una foto para continuar."); return; }
    setBusy(true);
    try {
      const path = await uploadPhoto(file, slot.id, kind);
      if (kind === "pickup") await runRpc(DB.rpc.confirmPickup, { p_slot_id: slot.id, p_photo_path: path });
      else {
        const point = kind === "arrival" && demo && simulationPoint.current ? simulationPoint.current : await getCurrentPosition();
        if (kind === "arrival") await runRpc(DB.rpc.confirmArrival, { p_slot_id: slot.id, p_lat: point.lat, p_lng: point.lng, p_photo_path: path }, { kind });
        else if (checkId) await runRpc(DB.rpc.submitCheck, { p_check_id: checkId, p_lat: point.lat, p_lng: point.lng, p_photo_path: path }, { kind, checkId });
      }
    } catch (error) { toast.error(friendlyError(error)); }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = ""; }
  };
  const choosePhoto = (kind: "pickup" | "arrival" | "check", checkId?: string) => {
    const input = inputRef.current;
    if (!input) return;
    input.onchange = () => { void takePhoto(kind, checkId); };
    input.click();
  };
  const simulate = async () => {
    const start = shop?.lat != null && shop.lng != null ? { lat: shop.lat, lng: shop.lng } : { lat: lat - 0.0036, lng };
    for (let i = 0; i < 10; i++) {
      const point = { lat: start.lat + (lat - start.lat) * (i + 1) / 10, lng: start.lng + (lng - start.lng) * (i + 1) / 10 };
      simulationPoint.current = point; setPosition(point);
      const channel = liveChannel.current;
      if (!channel) { toast.error("Espera a que se conecte el seguimiento para simular el recorrido."); return; }
      const { error } = await channel.send({ type: "broadcast", event: "pos", payload: { slot_id: slotId, ...point } });
      if (error) { toast.error(friendlyError(error)); return; }
      await new Promise((resolve) => window.setTimeout(resolve, 1000));
    }
  };

  if (!slot || !order) return <p className="card-cardboard p-5">Cargando puesto…</p>;
  const date = new Date(String(order.start_at)).toLocaleString("es", { dateStyle: "long", timeStyle: "short" });
  return <div className="space-y-4">
    <section className="card-cardboard space-y-3 p-4"><p className="font-marker text-xl">{String(order.message || "Puesto disponible")}</p><p>{date} · {String(order.hours)} horas</p><p>{UI.standRule}</p>{typeof order.stand_hint === "string" && <p><strong>Indicaciones:</strong> {order.stand_hint}</p>}<p><strong>Imprenta:</strong> {shop?.name || "Consulta las indicaciones del puesto"}</p></section>
    <ReviewStatus slotId={slot.id} status={slot.status} cancelReason={slot.cancel_reason} reviewNote={slot.pickup_review_note ?? slot.arrival_review_note ?? checks.find((check) => check.review_status === "rejected")?.review_note} rejected={slot.pickup_review_status === "rejected" || slot.arrival_review_status === "rejected" || checks.some((check) => check.review_status === "rejected")} />
    <SlotMap destination={{ lat, lng }} radius={radius} shop={shop ? { ...shop, lat: Number(shop.lat), lng: Number(shop.lng) } : null} position={position} showPosition={slot.status !== "open"} />
    {tooFarAttempt && <TooFarCard distance={tooFarAttempt.distance} radius={tooFarAttempt.radius} onRetry={() => choosePhoto(tooFarAttempt.kind, tooFarAttempt.checkId)} />}
    {slot.status === "open" && <button className="btn-primary min-h-12 w-full" disabled={busy || !pushEnabled} onClick={() => void runRpc(DB.rpc.acceptSlot, { p_slot_id: slot.id })}>{UI.acceptSlot}</button>}
    {slot.status === "open" && !pushEnabled && <p className="text-center text-sm">Activa las notificaciones en tu jornada antes de aceptar.</p>}
    {slot.status === "accepted" && <button className="btn-primary min-h-12 w-full" disabled={busy} onClick={() => choosePhoto("pickup")}>{UI.pickedUp}</button>}
    {slot.status === "picked_up" && <><button className="btn-primary min-h-12 w-full" disabled={busy} onClick={() => choosePhoto("arrival")}>{UI.arrived}</button>{demo && <button className="btn-secondary min-h-12 w-full" disabled={busy} onClick={() => void simulate()}>{UI.simulateRoute}</button>}</>}
    {slot.status === "on_site" && <section className="card-cardboard space-y-3 p-4"><h2 className="font-display text-xl font-bold">{UI.checkTitle}</h2>{checks.length === 0 ? <p>No tienes controles pendientes.</p> : checks.map((check) => <article key={check.id} className="space-y-2 border-t-2 border-ink pt-3"><p>Tiempo restante: {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</p><button className="btn-primary min-h-12 w-full" disabled={busy || remaining <= 0} onClick={() => choosePhoto("check", check.id)}>{UI.checkCta}</button></article>)}</section>}
    <input ref={inputRef} className="sr-only" type="file" accept="image/*" capture="environment" aria-label={LABELS.photo} />
  </div>;
}

export default function HolderSlotPage({ params }: Props) {
  const { id } = use(params);
  return <main className="app-column min-h-dvh space-y-5 bg-kraft px-4 py-6 text-ink"><BackHeader href={ROUTES.holder} /><SlotContent slotId={id} /></main>;
}
