/** Dibujo de cada puerta: cliente (cartel) o cartelero (persona con cartel). */
export function DoorArt({ holder }: { holder: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 64 48" className="h-8 w-10 shrink-0 text-ink" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    {holder ? <><circle cx="19" cy="13" r="6" /><path d="M9 42v-8a10 10 0 0 1 20 0v8M14 27l-5 8m15-8 6 8" /><rect x="34" y="9" width="24" height="17" rx="2" className="fill-sign" /><path d="M40 17h12M40 22h8M38 32h20M43 38h12" /></> : <><path d="M24 19h34v22H24z" className="fill-sign" /><path d="M32 27h18M32 33h12M41 41v6M17 47h47" /><circle cx="15" cy="13" r="6" /><path d="M15 20v17m0-10 9 4m-9 5-7 8m7-8 8 8" /></>}
  </svg>;
}
