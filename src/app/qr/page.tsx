"use client";

import { useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { BackHeader } from "@/components/app/back-header";
import { UI } from "@/lib/contract";

export default function QrPage() {
  const origin = useSyncExternalStore(() => () => {}, () => window.location.origin, () => "");
  const url = origin ? `${origin}/login?rol=cartelero` : "";

  return (
    <main className="app-column flex flex-1 flex-col items-center justify-center gap-8 px-4 py-8 text-center">
      <BackHeader />
      <h1 className="max-w-sm font-display text-4xl leading-tight">{UI.qrCall}</h1>
      <div className="card-cardboard grid min-h-80 w-full place-items-center p-6">
        {url ? <QRCodeSVG value={url} size={256} level="H" title="Código para registrarte como cartelero" /> : <span className="text-lg">Preparando código…</span>}
      </div>
    </main>
  );
}
