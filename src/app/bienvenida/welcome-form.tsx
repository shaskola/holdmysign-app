"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/app/brand";
import { DB, LABELS, UI } from "@/lib/contract";
import { homeFor, type Role } from "@/lib/role";
import { createClient } from "@/lib/supabase/client";

/** Quien entró con Google elige su rol una sola vez (set_role). El cartelero deja nombre y teléfono. */
export function WelcomeForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [role, setRole] = useState<Role>(params.get("rol") === "cartelero" ? "holder" : "client");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const supabase = createClient();
    try {
      const { error } = await supabase.rpc(DB.rpc.setRole, {
        p_role: role,
        p_full_name: fullName || null,
        p_phone: phone || null,
      });
      if (error) throw error;
      const { error: metaError } = await supabase.auth.updateUser({
        data: { role, full_name: fullName || null, phone: phone || null },
      });
      if (metaError) throw metaError;
      await supabase.auth.refreshSession();
      router.replace(homeFor(role));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="flex flex-col gap-2">
        <Brand />
        <h1 className="font-display text-3xl leading-tight">¡Bienvenido!</h1>
      </header>
      <form onSubmit={submit} className="card-cardboard flex flex-col gap-4 p-4">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setRole("client")} className={role === "client" ? "chip-on" : "chip"}>
            {UI.doorClient}
          </button>
          <button type="button" onClick={() => setRole("holder")} className={role === "holder" ? "chip-on" : "chip"}>
            {UI.doorHolder}
          </button>
        </div>
        {role === "holder" && (
          <>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {LABELS.fullName}
              <input className="field font-normal" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {LABELS.phone}
              <input className="field font-normal" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </label>
          </>
        )}
        <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full text-lg disabled:opacity-60">
          {UI.welcomeDone}
        </button>
      </form>
    </>
  );
}
