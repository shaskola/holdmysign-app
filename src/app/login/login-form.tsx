"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/app/brand";
import { LABELS, ROUTES, UI } from "@/lib/contract";
import { homeFor, roleOf, type Role } from "@/lib/role";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [role, setRole] = useState<Role | null>(
    params.get("rol") === "cartelero" ? "holder" : params.get("rol") === "cliente" ? "client" : null,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  const go = (r: Role | null) => {
    const next = params.get("next");
    router.replace(next && r && next.startsWith(homeFor(r)) ? next : homeFor(r));
    router.refresh();
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const mode = submitter?.value === "signUp" ? "signUp" : "signIn";
    if (mode === "signUp" && role === "holder" && (!fullName.trim() || !phone.trim())) {
      toast.error("Para crear tu cuenta de cartelero necesitamos tu nombre y teléfono.");
      return;
    }
    setBusy(true);
    const supabase = createClient();
    try {
      if (mode === "signIn") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        go(roleOf(data.user));
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { role, full_name: fullName || null, phone: phone || null } },
        });
        if (error) throw error;
        if (!data.session) throw new Error("La cuenta se creó, pero falta iniciar sesión. Toca Entrar.");
        go(roleOf(data.user));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo entrar.";
      toast.error(translateAuthError(message));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const rol = role === "holder" ? "cartelero" : "cliente";
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?rol=${rol}` },
    });
    if (error) toast.error("Google no está disponible ahora. Usa correo y contraseña.");
  }

  return (
    <>
      <header className="entrance flex flex-col items-center gap-3 text-center">
        <Brand className="text-4xl" />
        <HeroSign />
        <h1 className="max-w-sm text-balance text-lg font-semibold leading-snug text-ink">Personas reales sosteniendo tu cartel, donde quieras</h1>
      </header>
      <div className="entrance entrance-delay-1 grid grid-cols-2 gap-3">
        {(["client", "holder"] as const).map((r) => (
          <button key={r} type="button" onClick={() => setRole(r)} aria-pressed={role === r}
            aria-label={r === "client" ? UI.doorClient : UI.doorHolder}
            className={`card-cardboard pressable flex min-h-40 flex-col items-center justify-center gap-2 p-3 text-center ${role === r ? "rotate-[-1deg] bg-sign shadow-hard" : ""}`}>
            <DoorArt holder={r === "holder"} />
            <span className="font-display text-base leading-tight text-ink" aria-hidden="true">{r === "client" ? UI.doorClient : UI.doorHolder}</span>
            <span className="text-xs leading-snug text-ink" aria-hidden="true">{r === "client" ? "Pide personas que sostengan tu cartel" : "Gana sosteniendo carteles cerca de ti"}</span>
          </button>
        ))}
      </div>
      {role && (
        <form onSubmit={submit} className="entrance entrance-delay-2 card-cardboard flex flex-col gap-4 bg-paper p-5">
          <div className="flex flex-col gap-4">
            <Field label={LABELS.email} type="email" value={email} onChange={setEmail} autoComplete="email" required />
            <Field label={LABELS.password} type="password" value={password} onChange={setPassword} autoComplete="current-password" minLength={6} required />
          </div>
          {role === "holder" && <div className="reveal-fields flex flex-col gap-4">
            <p className="text-sm leading-snug text-ink">Si es tu primera vez, déjanos también tu nombre y teléfono.</p>
            <Field label={LABELS.fullName} value={fullName} onChange={setFullName} autoComplete="name" />
            <Field label={LABELS.phone} type="tel" value={phone} onChange={setPhone} autoComplete="tel" />
          </div>}
          <div className="flex flex-col gap-3">
            <button type="submit" value="signUp" disabled={busy} className="btn-primary pressable min-h-12 w-full text-lg active:pressable-active disabled:opacity-60">{UI.signUp}</button>
            <button type="submit" value="signIn" disabled={busy} className="btn-secondary pressable min-h-12 w-full active:pressable-active disabled:opacity-60">{UI.signIn}</button>
          </div>
          <div className="flex items-center gap-3 text-sm text-ink/60"><span className="h-px flex-1 bg-ink/20" /><span>o</span><span className="h-px flex-1 bg-ink/20" /></div>
          <button type="button" onClick={google} className="btn-secondary pressable flex min-h-12 w-full items-center justify-center gap-3 active:pressable-active"><GoogleMark />{UI.google}</button>
        </form>
      )}
      {role === null && <p className="entrance entrance-delay-2 text-center text-sm text-ink/70">Elige una puerta para seguir.</p>}
      <p className="text-center text-xs text-ink/60"><a href={ROUTES.home} className="underline underline-offset-4">Volver</a></p>
    </>
  );
}

function translateAuthError(message: string) {
  if (message === "Invalid login credentials") return "Correo o contraseña incorrectos.";
  if (message === "User already registered") return "Ese correo ya tiene cuenta. Toca Entrar.";
  if (message === "Password should be at least 6 characters") return "La contraseña debe tener al menos 6 caracteres.";
  return message;
}

function Field({ label, onChange, ...rest }: { label: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return <label className="flex flex-col gap-2 text-sm font-semibold text-ink">{label}<input {...rest} onChange={(e) => onChange(e.target.value)} className="field font-normal" /></label>;
}

function HeroSign() {
  return <svg aria-hidden="true" viewBox="0 0 120 92" className="h-24 w-32 text-ink" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"><path d="M28 19h66v36H28z" className="fill-sign" /><path d="M48 31h26M48 42h18M61 55v21M49 76h25M54 67l-9 7M69 67l9 7" /><circle cx="61" cy="64" r="7" className="fill-paper" /><path d="M45 74 35 84m43 0L68 74" /></svg>;
}

function DoorArt({ holder }: { holder: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 64 48" className="h-12 w-16 text-ink" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    {holder ? <><circle cx="19" cy="13" r="6" /><path d="M9 42v-8a10 10 0 0 1 20 0v8M14 27l-5 8m15-8 6 8" /><rect x="34" y="9" width="24" height="17" rx="2" className="fill-sign" /><path d="M40 17h12M40 22h8M38 32h20M43 38h12" /></> : <><path d="M24 19h34v22H24z" className="fill-sign" /><path d="M32 27h18M32 33h12M41 41v6M17 47h47" /><circle cx="15" cy="13" r="6" /><path d="M15 20v17m0-10 9 4m-9 5-7 8m7-8 8 8" /></>}
  </svg>;
}

function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#FFC107" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z"/><path fill="#FF3D00" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2A20 20 0 0 0 24 44Z"/><path fill="#4CAF50" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.2H5.8a20 20 0 0 0 0 17.6l6.8-5.2Z"/><path fill="#1976D2" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.8 15.2l6.8 5.2C14.2 15.6 18.7 12 24 12Z"/></svg>;
}
