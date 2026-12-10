// send-push: avisos push al cartelero.
// - { check_id }: "Foto de control" (la llama process_checks()).
// - { event_id }: revisión del cliente (pedir otra foto, reporte, cancelación), fila de push_events.
// No confía en el cuerpo: reclama la fila con la clave de servicio (pendiente, reciente y sin aviso previo)
// antes de enviar, así cada control o evento se avisa una sola vez.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import webpush from "npm:web-push@3.6.7";

const CHECK_PUSH_TITLE = "📸 Foto de control: tienes 5 minutos"; // = UI.checkPushTitle en contract.ts

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT")!,
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);

  let body: { check_id?: unknown; event_id?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "INVALID_BODY" }, 400);
  }
  const twoMinutesAgo = new Date(Date.now() - 2 * 60_000).toISOString();

  if (body?.event_id !== undefined) {
    const eventId = body.event_id;
    if (typeof eventId !== "string" || !UUID.test(eventId)) return json({ error: "INVALID_EVENT_ID" }, 400);
    const { data: ev, error } = await supabase
      .from("push_events")
      .update({ sent_at: new Date().toISOString() })
      .eq("id", eventId)
      .is("sent_at", null)
      .gte("created_at", twoMinutesAgo)
      .select("id, user_id, title, body, url")
      .maybeSingle();
    if (error) {
      console.error("claim event failed", error);
      return json({ error: "DB_ERROR" }, 500);
    }
    if (!ev) return json({ sent: 0, skipped: "NOT_PENDING" });
    return sendToUser(ev.user_id, { title: ev.title, body: ev.body, url: ev.url, tag: `event-${ev.id}` });
  }

  const checkId = body?.check_id;
  if (typeof checkId !== "string" || !UUID.test(checkId)) return json({ error: "INVALID_CHECK_ID" }, 400);

  // Reclama el aviso de forma atómica: sólo controles pendientes, recientes y sin aviso.
  const { data: check, error } = await supabase
    .from("slot_checks")
    .update({ pushed_at: new Date().toISOString() })
    .eq("id", checkId)
    .eq("status", "pending")
    .is("pushed_at", null)
    .gte("created_at", twoMinutesAgo)
    .select("id, slot_id, holder_id")
    .maybeSingle();
  if (error) {
    console.error("claim check failed", error);
    return json({ error: "DB_ERROR" }, 500);
  }
  if (!check) return json({ sent: 0, skipped: "NOT_PENDING" });

  return sendToUser(check.holder_id, {
    title: CHECK_PUSH_TITLE,
    body: "Abre HoldMySign y toma la foto desde tu puesto.",
    url: `/cartelero/puesto/${check.slot_id}?check=${check.id}`,
    tag: `check-${check.id}`,
  });
});

type PushPayload = { title: string; body: string; url: string; tag: string };

async function sendToUser(userId: string, payload: PushPayload) {
  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) {
    console.error("load subscriptions failed", error);
    return json({ error: "DB_ERROR" }, 500);
  }

  const message = JSON.stringify(payload);
  let sent = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message,
        { TTL: 300, urgency: "high" },
      );
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", s.id); // suscripción vencida
      } else {
        console.error("push failed", status, e);
      }
    }
  }
  return json({ sent, total: subs?.length ?? 0 });
}
