import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ROUTES } from "@/lib/contract";
import { Brand } from "./brand";

/** Encabezado con botón «Volver» (flecha + texto) y logo. Mismo en todas las pantallas secundarias. */
export function BackHeader({ href = ROUTES.home, showBrand = true, className = "" }: { href?: string; showBrand?: boolean; className?: string }) {
  return (
    <header className={`flex w-full items-center justify-between gap-4 ${className}`}>
      <Link href={href} className="btn-secondary inline-flex min-h-12 items-center gap-2 px-4 py-2 text-base">
        <ArrowLeft aria-hidden="true" className="size-5" strokeWidth={3} />
        Volver
      </Link>
      {showBrand && <Brand />}
    </header>
  );
}
