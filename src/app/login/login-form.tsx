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
      toast.error(err instanceof Error ? err.message : "No se pudo entrar.");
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
      <header className="flex flex-col gap-2">
        <Brand />
        <h1 className="font-display text-3xl leading-tight">¿Qué quieres hacer hoy?</h1>
      </header>

      <div className="grid grid-cols-2 gap-3">
        {(["client", "holder"] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRole(r)}
            aria-pressed={role === r}
            className={`card-cardboard flex min-h-28 flex-col items-start justify-end gap-1 p-4 text-left font-display text-lg leading-tight ${role === r ? "bg-sign" : ""}`}
          >
            <span aria-hidden="true" className="text-3xl">{r === "client" ? "🪧" : "💵"}</span>
            {r === "client" ? UI.doorClient : UI.doorHolder}
          </button>
        ))}
      </div>

      {role && (
        <form onSubmit={submit} className="card-cardboard flex flex-col gap-4 p-4">
          <Field label={LABELS.email} type="email" value={email} onChange={setEmail} autoComplete="email" required />
          <Field
            label={LABELS.password}
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            minLength={6}
            required
          />
          {role === "holder" && (
            <>
              <p className="text-xs">Si es tu primera vez, déjanos también tu nombre y teléfono.</p>
              <Field label={LABELS.fullName} value={fullName} onChange={setFullName} autoComplete="name" />
              <Field label={LABELS.phone} type="tel" value={phone} onChange={setPhone} autoComplete="tel" />
            </>
          )}
          <button type="submit" value="signIn" disabled={busy} className="btn-primary min-h-12 w-full text-lg disabled:opacity-60">
            {UI.signIn}
          </button>
          <button type="submit" value="signUp" disabled={busy} className="btn-secondary min-h-12 w-full disabled:opacity-60">
            {UI.signUp}
          </button>
          <button type="button" onClick={google} className="btn-secondary min-h-12 w-full">
            {UI.google}
          </button>
        </form>
      )}
      {role === null && <p className="text-sm">Elige una puerta para seguir.</p>}
      <p className="text-xs opacity-70">
        <a href={ROUTES.home} className="underline">
          Volver
        </a>
      </p>
    </>
  );
}

function Field({
  label,
  onChange,
  ...rest
}: { label: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {label}
      <input {...rest} onChange={(e) => onChange(e.target.value)} className="field font-normal" />
    </label>
  );
}
