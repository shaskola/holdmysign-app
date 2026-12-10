"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { BackHeader } from "@/components/app/back-header";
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

  return <>
    <BackHeader showBrand={false} />
    <header className="entrance flex flex-col items-center gap-3 text-center">
      <Brand className="text-4xl" />
      <svg aria-hidden="true" viewBox="0 0 120 92" className="h-24 w-32 text-ink" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M28 19h66v36H28z" className="fill-sign" /><path d="M48 31h26M48 42h18M61 55v21M49 76h25M54 67l-9 7M69 67l9 7" /><circle cx="61" cy="64" r="7" className="fill-paper" /><path d="M45 74 35 84m43 0L68 74" />
      </svg>
      <h1 className="font-display text-3xl leading-tight text-ink">¡Bienvenido!</h1>
      <p className="max-w-sm text-balance text-sm leading-snug text-ink/75">Personas reales sosteniendo tu cartel, donde quieras</p>
    </header>
    <form onSubmit={submit} className="entrance entrance-delay-1 card-cardboard flex flex-col gap-5 bg-paper p-5">
      <div className="grid grid-cols-2 gap-3">
        {(["client", "holder"] as const).map((r) => <button key={r} type="button" onClick={() => setRole(r)} aria-pressed={role === r}
          aria-label={r === "client" ? UI.doorClient : UI.doorHolder}
          className={`card-cardboard pressable flex min-h-32 flex-col items-center justify-center gap-2 p-3 text-center ${role === r ? "rotate-[-1deg] bg-sign" : ""}`}>
          <WelcomeDoorArt holder={r === "holder"} />
          <span className="font-display text-sm leading-tight" aria-hidden="true">{r === "client" ? UI.doorClient : UI.doorHolder}</span>
          <span className="text-xs leading-snug" aria-hidden="true">{r === "client" ? "Pide personas que sostengan tu cartel" : "Gana sosteniendo carteles cerca de ti"}</span>
        </button>)}
      </div>
      {role === "holder" && <div className="reveal-fields flex flex-col gap-4">
        <WelcomeField label={LABELS.fullName} value={fullName} onChange={setFullName} required />
        <WelcomeField label={LABELS.phone} type="tel" value={phone} onChange={setPhone} required />
      </div>}
      <button type="submit" disabled={busy} className="btn-primary pressable min-h-12 w-full text-lg active:pressable-active disabled:opacity-60">{UI.welcomeDone}</button>
    </form>
  </>;
}

function WelcomeField({ label, onChange, ...rest }: { label: string; onChange: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return <label className="flex flex-col gap-2 text-sm font-semibold text-ink">{label}<input {...rest} onChange={(e) => onChange(e.target.value)} className="field font-normal" /></label>;
}

function WelcomeDoorArt({ holder }: { holder: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 64 48" className="h-12 w-16 text-ink" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    {holder ? <><circle cx="19" cy="13" r="6" /><path d="M9 42v-8a10 10 0 0 1 20 0v8M14 27l-5 8m15-8 6 8" /><rect x="34" y="9" width="24" height="17" rx="2" className="fill-sign" /><path d="M40 17h12M40 22h8M38 32h20M43 38h12" /></> : <><path d="M24 19h34v22H24z" className="fill-sign" /><path d="M32 27h18M32 33h12M41 41v6M17 47h47" /><circle cx="15" cy="13" r="6" /><path d="M15 20v17m0-10 9 4m-9 5-7 8m7-8 8 8" /></>}
  </svg>;
}
