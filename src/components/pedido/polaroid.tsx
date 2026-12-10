"use client";
import { useEffect, useState } from "react";
import { REVIEW_TEST_IDS, UI } from "@/lib/contract";
import { photoUrl } from "@/lib/photos";
import type { ReviewStatus } from "./types";

const time = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) : "";

/** Foto verificada con marco de polaroid: distancia y hora. */
export function Polaroid({ path, label, distance, at, kind, review = "pending" }: { path: string; label: string; distance?: number | null; at?: string | null; kind: "pickup" | "arrival" | "check"; review?: ReviewStatus }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    photoUrl(path).then(setSrc, () => setFailed(true));
  }, [path]);
  return (
    <figure data-testid={REVIEW_TEST_IDS.photoCard} data-kind={kind} data-review={review} className="w-36 shrink-0 rotate-[-1.5deg] border-2 border-ink bg-paper p-2 pb-3 shadow-hard-sm odd:rotate-[1.5deg]">
      <div className="aspect-square w-full bg-kraft/40">
        {src && <img src={src} alt={label} className="h-full w-full object-cover" />}
        {failed && <p className="p-2 text-xs">No se pudo cargar la foto.</p>}
      </div>
      <figcaption className="mt-2 flex flex-col gap-0.5 text-xs">
        <span className="font-bold text-verified">{UI.verified}</span>
        <span>
          {label}
          {distance != null ? ` · a ${Math.round(distance)} m` : ""}
          {at ? ` · ${time(at)}` : ""}
        </span>
      </figcaption>
    </figure>
  );
}

export { time };
