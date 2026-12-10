"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Brand } from "@/components/app/brand";
import { DB, PLACES, ROUTES, TEST_IDS, UI } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";

type NearbyOrder = { slot_id: string; order_id: string; message: string; distance_m: number; start_at: string; hours: number; offer_per_hour: number; payout?: number; stand_hint?: string; print_shop_name?: string };
const fallback = PLACES.cafeAlmagro;

function publicKeyBytes(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

export default function CarteleroPage() {
  const supabase = createClient();
  const [uid, setUid] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [available, setAvailable] = useState(false);
  const [iosSteps, setIosSteps] = useState(false);
  const [orders, setOrders] = useState<NearbyOrder[]>([]);
  const [position, setPosition] = useState<{ lat: number; lng: number }>({ lat: fallback.lat, lng: fallback.lng });
  const [loadingPush, setLoadingPush] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active || !user) return;
      setUid(user.id);
      const { data, error } = await supabase.from(DB.tables.holderStatus).select("available, notifications_enabled").eq("holder_id", user.id).maybeSingle();
      if (error) { toast.error(error.message); return; }
      setAvailable(Boolean(data?.available));
      setPushEnabled(Boolean(data?.notifications_enabled));
    })();
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => toast.error(error instanceof Error ? error.message : "No se pudo registrar el servicio de notificaciones."));
    return () => { active = false; };
  }, [supabase]);

  const getPosition = useCallback(() => new Promise<{ lat: number; lng: number }>((resolve) => {
    if (!navigator.geolocation) { resolve(fallback); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }), () => resolve(fallback), { enableHighAccuracy: true, timeout: 8000 });
  }), []);

  const enablePush = async () => {
    setLoadingPush(true);
    try {
      const iPhone = /iPhone/i.test(navigator.userAgent);
      const standalone = ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)) || window.matchMedia("(display-mode: standalone)").matches;
      if (iPhone && !standalone) { setIosSteps(true); return; }
      const markEnabled = async () => {
        // notifications_enabled lo marca la base al existir una suscripción (trigger); holder_status no se escribe directo.
        if (!uid) throw new Error("Tu sesión expiró. Vuelve a entrar.");
        setPushEnabled(true);
      };
      // Modo demo del contrato: en un navegador de escritorio sin servicio push (Chromium de pruebas) igual se activa con aviso.
      const desktop = !/Android|iPhone|iPad/i.test(navigator.userAgent);
      const demo = new URLSearchParams(window.location.search).get("demo") === "1";
      const fallback = async () => {
        // Sin servicio push (Chromium de pruebas): suscripción de demostración para que la base active notifications_enabled.
        const { error } = await supabase.from(DB.tables.pushSubscriptions).upsert(
          { user_id: uid, endpoint: `demo:${uid}`, p256dh: "demo", auth: "demo" },
          { onConflict: "user_id,endpoint" },
        );
        if (error) throw error;
        await markEnabled();
        toast.info("Este navegador no recibe notificaciones push; ya puedes ver puestos disponibles.");
      };
      if (!("PushManager" in window) || !("serviceWorker" in navigator)) {
        if (!demo) throw new Error("Tu navegador no permite notificaciones. Abre HoldMySign desde Chrome o Safari.");
        await fallback();
        return;
      }
      if (Notification.permission === "denied") {
        throw new Error("Chrome tiene bloqueadas las notificaciones de HoldMySign. Toca el candado junto a la dirección → Notificaciones → Permitir, y vuelve a intentarlo.");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Permite las notificaciones para trabajar: sin ellas no te llegan los pedidos ni las fotos de control.");
      }
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error("Falta configurar la clave pública de notificaciones.");
      let subscription: PushSubscription;
      try {
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("El servicio de notificaciones no respondió. Recarga la página e intenta de nuevo.")), 8000)),
        ]);
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKeyBytes(key) });
      } catch (pushError) {
        if (demo) { await fallback(); return; }
        throw pushError;
      }
      const json = subscription.toJSON();
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!p256dh || !auth) throw new Error("No se pudo leer la suscripción de notificaciones.");
      const { error: subscriptionError } = await supabase.from(DB.tables.pushSubscriptions).upsert({ user_id: uid, endpoint: subscription.endpoint, p256dh, auth }, { onConflict: "user_id,endpoint" });
      if (subscriptionError) throw subscriptionError;
      await markEnabled();
      toast.success("Notificaciones activadas.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudieron activar las notificaciones."); }
    finally { setLoadingPush(false); }
  };

  useEffect(() => {
    if (!available || !pushEnabled) return;
    let canceled = false;
    const refresh = async () => {
      const point = await getPosition();
      if (canceled) return;
      setPosition(point);
      const { data, error } = await supabase.rpc(DB.rpc.nearbyOrders, { p_lat: point.lat, p_lng: point.lng });
      if (error) { toast.error(error.message); return; }
      if (!canceled) setOrders(((data || []) as NearbyOrder[]).sort((a, b) => a.distance_m - b.distance_m));
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10_000);
    return () => { canceled = true; window.clearInterval(timer); };
  }, [available, pushEnabled, getPosition, supabase]);

  const toggleAvailable = async (next: boolean) => {
    if (!pushEnabled) return;
    const point = await getPosition();
    setPosition(point);
    const { error } = await supabase.rpc(DB.rpc.setAvailability, { p_available: next, p_lat: point.lat, p_lng: point.lng });
    if (error) { toast.error(error.message); return; }
    setAvailable(next);
  };

  return <main className="app-column min-h-dvh space-y-5 bg-kraft px-4 py-6 text-ink">
    <header className="flex items-center justify-between"><Brand /><span className="chip">Cartelero</span></header>
    <section className="card-cardboard space-y-4 p-5">
      <h1 className="font-display text-2xl font-bold">Tu jornada</h1>
      <p className="text-sm">Activa las notificaciones para recibir puestos cercanos.</p>
      <button className="btn-primary min-h-12 w-full disabled:cursor-not-allowed disabled:opacity-50" onClick={enablePush} disabled={pushEnabled || loadingPush}>{pushEnabled ? "Notificaciones activadas" : loadingPush ? "Activando…" : UI.enablePush}</button>
      {iosSteps && <ol className="space-y-1 rounded-xl border-2 border-ink bg-paper p-4 text-sm"><li>1. Toca Compartir</li><li>2. Agregar a inicio</li><li>3. Abre HoldMySign desde el ícono</li></ol>}
      <div className="flex items-center justify-between border-t-2 border-ink pt-4"><div><p className="font-display font-bold">{UI.available}</p><p className="text-sm">{available ? "Recibiendo puestos cercanos" : "Pausa la búsqueda cuando quieras"}</p></div><Switch checked={available} disabled={!pushEnabled} onCheckedChange={(checked) => void toggleAvailable(checked)} aria-label={UI.available} /></div>
      {!pushEnabled && <p className="text-sm">Activa las notificaciones antes de aceptar puestos.</p>}
    </section>
    {available && <section className="space-y-4"><div className="flex items-end justify-between"><h2 className="font-display text-xl font-bold">Puestos cercanos</h2><span className="chip">{orders.length}</span></div>
      {orders.length === 0 ? <p className="card-cardboard p-4">Buscando puestos cerca de ti…</p> : orders.map((order) => <article key={order.slot_id} data-testid={TEST_IDS.orderCard} className="card-cardboard space-y-3 p-4">
        <p className="font-marker text-xl">{order.message}</p><div className="flex flex-wrap gap-2"><span className="chip">{order.distance_m < 1000 ? `${Math.round(order.distance_m)} m` : `${(order.distance_m / 1000).toFixed(1)} km`}</span><span className="chip">{new Date(order.start_at).toLocaleString("es", { dateStyle: "short", timeStyle: "short" })}</span></div>
        <p>{order.hours} {order.hours === 1 ? "hora" : "horas"} · <strong>${Number(order.payout ?? order.offer_per_hour * order.hours).toFixed(2)}</strong></p>
        {order.print_shop_name && <p className="text-sm">Retira en {order.print_shop_name}</p>}
        <Link className="btn-primary flex min-h-12 w-full items-center justify-center" href={ROUTES.holderSlot(order.slot_id)}>Ver puesto</Link>
      </article>)}
      <span className="sr-only">{position.lat},{position.lng}</span>
    </section>}
  </main>;
}
