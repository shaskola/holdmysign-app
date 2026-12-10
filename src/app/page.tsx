import Link from "next/link";
import { Brand } from "@/components/app/brand";
import { DoorArt } from "@/components/app/door-art";
import { ROUTES, UI } from "@/lib/contract";

const STEPS = [
  { n: "1", title: "Marca el punto", text: "Elige dónde quieres tu cartel en el mapa." },
  { n: "2", title: "Elige el cartel", text: "Formato, mensaje, horas y tu oferta." },
  { n: "3", title: "Míralo en vivo", text: "Fotos verificadas y ubicación en tiempo real." },
];

const DOORS = [
  { rol: "cliente", holder: false, label: UI.doorClient, text: "Pide personas que sostengan tu cartel", primary: true },
  { rol: "cartelero", holder: true, label: UI.doorHolder, text: "Gana sosteniendo carteles cerca de ti", primary: false },
];

export default function Home() {
  return (
    <main className="app-column flex flex-1 flex-col gap-6 px-4 pb-8 pt-10">
      <header className="entrance flex flex-col items-center gap-2 text-center">
        <Brand className="text-5xl" />
        <h1 className="max-w-xs text-balance font-display text-xl leading-tight text-ink">Personas reales sosteniendo tu cartel, donde quieras</h1>
      </header>

      <div aria-label="Dos personas sostienen un cartel" className="entrance entrance-delay-1 flex flex-col items-center gap-2">
        <div className="grid min-h-24 w-full rotate-[-1.5deg] place-items-center border-[3px] border-ink bg-sign px-4 text-center font-marker text-3xl text-ink shadow-hard">
          ¡2x1 en café!
        </div>
        <svg aria-hidden="true" viewBox="0 0 180 72" className="h-12 w-36 text-ink" fill="none">
          <circle cx="42" cy="14" r="10" fill="currentColor" />
          <path d="M42 26v28m0-19-17 12m17-12 17 12m-17 7-12 15m12-15 12 15M138 14a10 10 0 1 0 0 .1M138 26v28m0-19-17 12m17-12 17 12m-17 7-12 15m12-15 12 15" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
          <path d="M56 29h68" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>

      <nav aria-label="Elige cómo usar HoldMySign" className="entrance entrance-delay-2 grid grid-cols-2 gap-3">
        {DOORS.map((d) => (
          <Link key={d.rol} href={`${ROUTES.login}?rol=${d.rol}`}
            className={`card-cardboard pressable flex flex-col gap-2 p-3 active:pressable-active ${d.primary ? "bg-sign" : ""}`}>
            <span className="flex items-center gap-2">
              <DoorArt holder={d.holder} />
              <span className="font-display text-sm leading-tight text-ink">{d.label}</span>
            </span>
            <span className="text-xs leading-snug text-ink">{d.text}</span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="como-funciona" className="entrance entrance-delay-3 card-cardboard flex flex-col gap-3 bg-paper p-4">
        <h2 id="como-funciona" className="font-display text-base text-ink">Cómo funciona</h2>
        <ol className="flex flex-col gap-3">
          {STEPS.map((s) => (
            <li key={s.n} className="flex items-start gap-3">
              <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-[3px] border-ink bg-sign font-display text-sm text-ink">{s.n}</span>
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-ink">{s.title}</span>
                <span className="text-xs leading-snug text-ink/70">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <Link href={ROUTES.coverage} className="text-center text-sm font-semibold text-ink underline underline-offset-4">Ver cobertura en vivo</Link>
    </main>
  );
}
