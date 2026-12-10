"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ROUTES, UI } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";

/** Cierra la sesión y vuelve a la portada. Mismo botón en todas las pantallas con sesión. */
export function SignOutButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    const { error } = await createClient().auth.signOut();
    if (error) {
      setBusy(false);
      toast.error("No pudimos cerrar tu sesión. Inténtalo de nuevo.");
      return;
    }
    router.replace(ROUTES.home);
    router.refresh();
  }

  return (
    <button type="button" onClick={signOut} disabled={busy} aria-label={UI.signOutLabel}
      className={`chip pressable inline-flex shrink-0 whitespace-nowrap min-h-10 items-center gap-1.5 text-ink active:pressable-active disabled:opacity-60 ${className}`}>
      <LogOut aria-hidden="true" className="size-4" strokeWidth={2.5} />
      {UI.signOut}
    </button>
  );
}
