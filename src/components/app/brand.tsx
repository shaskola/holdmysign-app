import Link from "next/link";
import { ROUTES, UI } from "@/lib/contract";

/** Logo de texto: mismo en todas las pantallas. */
export function Brand({ className = "" }: { className?: string }) {
  return (
    <Link href={ROUTES.home} className={`font-marker text-2xl leading-none text-ink ${className}`}>
      {UI.appName}
    </Link>
  );
}
