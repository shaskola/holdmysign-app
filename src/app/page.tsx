import Link from "next/link";
import { ROUTES, UI } from "@/lib/contract";

export default function Home() {
  return (
    <main className="app-column flex flex-1 flex-col justify-center gap-6 px-4 py-8">
      <h1 className="font-marker text-6xl leading-none">{UI.appName}</h1>
      <p className="font-display text-2xl leading-tight">Personas reales sosteniendo tu cartel, donde quieras.</p>
      <div aria-label="Dos personas sostienen un cartel" className="card-cardboard flex flex-col items-center gap-3 p-5">
        <div className="grid min-h-32 w-full place-items-center border-[3px] border-ink bg-sign px-4 text-center font-marker text-4xl shadow-hard-sm">
          ¡2x1 en café!
        </div>
        <svg aria-hidden="true" viewBox="0 0 180 72" className="h-16 w-44 text-ink" fill="none">
          <circle cx="42" cy="14" r="10" fill="currentColor" />
          <path d="M42 26v28m0-19-17 12m17-12 17 12m-17 7-12 15m12-15 12 15M138 14a10 10 0 1 0 0 .1M138 26v28m0-19-17 12m17-12 17 12m-17 7-12 15m12-15 12 15" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
          <path d="M56 29h68" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
      <ol className="grid gap-2 text-base font-semibold">
        <li>1. Marca el punto</li>
        <li>2. Elige el cartel</li>
        <li>3. Míralo en vivo</li>
      </ol>
      <Link href={`${ROUTES.login}?rol=cliente`} className="btn-primary flex min-h-12 items-center justify-center text-center text-lg">
        {UI.doorClient}
      </Link>
      <Link href={`${ROUTES.login}?rol=cartelero`} className="btn-secondary flex min-h-12 items-center justify-center text-center text-lg">
        {UI.doorHolder}
      </Link>
      <Link href={ROUTES.coverage} className="text-center font-semibold underline underline-offset-4">Ver cobertura en vivo</Link>
    </main>
  );
}
