"use client";

import { UI } from "@/lib/contract";

type TooFarCardProps = {
  distance: number;
  radius: number;
  onRetry: () => void;
};

export function TooFarCard({ distance, radius, onRetry }: TooFarCardProps) {
  const progress = distance <= 0 ? 100 : Math.min(100, (radius / distance) * 100);

  return (
    <section role="alert" className="space-y-3 rounded-card border-[3px] border-ink bg-target-soft p-4 shadow-hard">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="text-2xl leading-none">📍</span>
        <p className="font-display font-bold">{UI.tooFar(distance, radius)}</p>
      </div>
      <div aria-label={`${Math.round(distance)} m de distancia; radio de ${radius} m`} className="h-3 overflow-hidden border-2 border-ink bg-paper">
        <div className="h-full bg-target" style={{ width: `${progress}%` }} />
      </div>
      <button type="button" className="btn-primary min-h-12 w-full" onClick={onRetry}>Reintentar</button>
    </section>
  );
}
