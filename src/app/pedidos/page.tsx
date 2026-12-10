import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/app/brand";
import { SignOutButton } from "@/components/app/sign-out-button";
import { ROUTES, UI } from "@/lib/contract";
import { createClient } from "@/lib/supabase/server";

const STATUS: Record<string, { label: string; className: string }> = {
  open: { label: "Buscando carteleros", className: "chip bg-sign" },
  in_progress: { label: "En curso", className: "chip bg-sign" },
  done: { label: "Terminado", className: "chip-on" },
  cancelled: { label: "Cancelado", className: "chip opacity-70" },
};

const when = new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const money = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });

export default async function MyOrdersPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, place_name, message, start_at, hours, people, total, status")
    .eq("client_id", auth.user?.id ?? "")
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <main className="app-column flex flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between gap-2"><Brand /><SignOutButton /></header>
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-display text-3xl leading-tight text-ink">{UI.myOrders}</h1>
        <Link href={ROUTES.order} className="btn-primary pressable inline-flex min-h-10 shrink-0 items-center gap-1.5 px-4 py-2 text-sm active:pressable-active">
          <Plus aria-hidden="true" className="size-4" strokeWidth={3} />Nuevo
        </Link>
      </div>

      {error && <p role="alert" className="card-cardboard p-4 text-sm text-ink">No pudimos cargar tus pedidos. Recarga la página.</p>}

      {!error && orders?.length === 0 && (
        <div className="card-cardboard flex flex-col items-center gap-3 p-6 text-center">
          <p className="font-display text-lg text-ink">Aún no tienes pedidos</p>
          <p className="text-sm text-ink/70">Marca un punto en el mapa y te conseguimos personas que sostengan tu cartel.</p>
          <Link href={ROUTES.order} className="btn-primary pressable mt-1 inline-flex min-h-12 items-center px-6 active:pressable-active">{UI.newOrder}</Link>
        </div>
      )}

      {!!orders?.length && (
        <ul className="flex flex-col gap-3">
          {orders.map((o) => {
            const st = STATUS[o.status] ?? STATUS.open;
            return (
              <li key={o.id}>
                <Link href={ROUTES.track(o.id)} className="card-cardboard pressable flex items-center gap-3 p-4 active:pressable-active">
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate font-marker text-xl leading-tight text-ink">{o.message}</span>
                    <span className="truncate text-sm font-semibold text-ink">{o.place_name}</span>
                    <span className="text-xs text-ink/70">{when.format(new Date(o.start_at))} · {o.hours} h · {o.people} {o.people === 1 ? "persona" : "personas"}</span>
                    <span className="mt-1 flex items-center gap-2"><span className={`${st.className} text-xs`}>{st.label}</span><span className="text-sm font-semibold text-ink">{money.format(Number(o.total))}</span></span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink" strokeWidth={3} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
