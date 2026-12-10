import Link from "next/link";
import { ROUTES, UI } from "@/lib/contract";

export default function Home() {
  return (
    <main className="app-column flex flex-1 flex-col justify-center gap-6 px-4 py-8">
      <h1 className="font-marker text-5xl leading-none">{UI.appName}</h1>
      <p className="font-display text-2xl leading-tight">Personas reales sosteniendo tu cartel, donde quieras.</p>
      <Link href={`${ROUTES.login}?rol=cliente`} className="btn-primary min-h-12 text-center text-lg">
        {UI.doorClient}
      </Link>
      <Link href={`${ROUTES.login}?rol=cartelero`} className="btn-secondary min-h-12 text-center text-lg">
        {UI.doorHolder}
      </Link>
    </main>
  );
}
