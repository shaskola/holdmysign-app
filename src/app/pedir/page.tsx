import { Suspense } from "react";
import { OrderFlow } from "@/components/pedir/order-flow";

export default function OrderPage() {
  return (
    <Suspense fallback={<main className="grid h-dvh place-items-center bg-kraft text-ink">Cargando mapa…</main>}>
      <OrderFlow />
    </Suspense>
  );
}
