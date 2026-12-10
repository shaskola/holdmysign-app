import Image from "next/image";
import Link from "next/link";
import { Brand } from "@/components/app/brand";
import { DoorArt } from "@/components/app/door-art";
import { ROUTES, UI } from "@/lib/contract";

const STEPS = [
  { n: "1", title: "Marca el punto", text: "Elige dónde quieres tu cartel en el mapa." },
  { n: "2", title: "Elige el cartel", text: "Formato, mensaje, horas y tu oferta." },
  { n: "3", title: "Míralo en vivo", text: "Fotos verificadas y ubicación en tiempo real." },
];

const PINS = [
  { n: "3", x: "18%", y: "20%" },
  { n: "5", x: "82%", y: "24%" },
  { n: "6", x: "30%", y: "84%" },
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

      <div aria-label="Mapa de Manta con un cartel y carteleros cerca" className="entrance entrance-delay-1 card-cardboard relative aspect-[4/3] overflow-hidden">
        <Image src="/hero-map.webp" alt="" fill priority sizes="430px" className="object-cover" />
        {PINS.map((pin) => (
          <span key={pin.n} aria-hidden="true" style={{ left: pin.x, top: pin.y }}
            className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-ink bg-sign font-display text-xs text-ink shadow-hard-sm">{pin.n}</span>
        ))}
        <div className="absolute inset-x-6 top-1/2 grid min-h-20 -translate-y-1/2 rotate-[-2deg] place-items-center border-[3px] border-ink bg-sign px-4 text-center font-marker text-3xl text-ink shadow-hard">
          ¡2x1 en café!
        </div>
        <span className="absolute bottom-2 right-2 rounded-full border-2 border-ink bg-paper px-3 py-1 text-xs font-semibold text-ink">14 carteleros cerca</span>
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
