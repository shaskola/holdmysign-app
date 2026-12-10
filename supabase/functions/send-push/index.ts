// send-push: aviso de "Foto de control" al cartelero.
// La llama process_checks() (pg_net) con { check_id }. No confía en el cuerpo:
// lee el control con la clave de servicio, exige que esté pendiente y sin aviso previo,
// y lo marca como avisado antes de enviar (un control = un aviso).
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

  let checkId: unknown;
  try {
    checkId = (await req.json())?.check_id;
  } catch {
    return json({ error: "INVALID_BODY" }, 400);
  }
  if (typeof checkId !== "string" || !UUID.test(checkId)) return json({ error: "INVALID_CHECK_ID" }, 400);

  // Reclama el aviso de forma atómica: sólo controles pendientes, recientes y sin aviso.
  const { data: check, error } = await supabase
    .from("slot_checks")
    .update({ pushed_at: new Date().toISOString() })
    .eq("id", checkId)
    .eq("status", "pending")
    .is("pushed_at", null)
    .gte("created_at", new Date(Date.now() - 2 * 60_000).toISOString())
    .select("id, slot_id, holder_id")
    .maybeSingle();
  if (error) {
    console.error("claim check failed", error);
    return json({ error: "DB_ERROR" }, 500);
  }
  if (!check) return json({ sent: 0, skipped: "NOT_PENDING" });

  const { data: subs, error: subsError } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", check.holder_id);
  if (subsError) {
    console.error("load subscriptions failed", subsError);
    return json({ error: "DB_ERROR" }, 500);
  }

  const payload = JSON.stringify({
    title: CHECK_PUSH_TITLE,
    body: "Abre HoldMySign y toma la foto desde tu puesto.",
    url: `/cartelero/puesto/${check.slot_id}?check=${check.id}`,
    tag: `check-${check.id}`,
  });

  let sent = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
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
});
