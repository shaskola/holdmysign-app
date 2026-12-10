import { ListChecks } from "lucide-react";
import Link from "next/link";
import { ROUTES, UI } from "@/lib/contract";

/** Acceso a «Mis pedidos». Mismo estilo que el botón Salir. */
export function MyOrdersLink({ className = "" }: { className?: string }) {
  return (
    <Link href={ROUTES.myOrders} aria-label={UI.myOrders} className={`chip pressable inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap text-ink active:pressable-active ${className}`}>
      <ListChecks aria-hidden="true" className="hidden size-4 min-[400px]:block" strokeWidth={2.5} />
      {UI.myOrdersShort}
    </Link>
  );
}
