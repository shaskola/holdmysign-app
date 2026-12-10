"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { APIProvider, Circle, Map, useMap, useMapsLibrary } from "@vis.gl/react-google-maps";
import { toast } from "sonner";
import { Brand } from "@/components/app/brand";
import { MyOrdersLink } from "@/components/app/my-orders-link";
import { SignOutButton } from "@/components/app/sign-out-button";
import { MAP_ID } from "@/components/app/maps-provider";
import { DB, FORMATS, friendlyError, LABELS, PLACES, ROUTES, RULES, TEST_IDS, UI, priceOrder, type FormatCode } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";

type PlacePrediction = { placeId: string; description: string };
type LatLng = { lat: number; lng: number };

function MapsOrder({ demo, demoCenter }: { demo: boolean; demoCenter?: LatLng }) {
  const [step, setStep] = useState(1);
  const [center, setCenter] = useState<LatLng>(demoCenter ?? { lat: PLACES.cafeAlmagro.lat, lng: PLACES.cafeAlmagro.lng });
  const [zoom, setZoom] = useState(demo ? 18 : 17);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [placeName, setPlaceName] = useState("");
  const [radiusKey, setRadiusKey] = useState<keyof typeof RULES.radii>("door");
  const [standHint, setStandHint] = useState<string>(UI.standHints[0]);
  const [standOther, setStandOther] = useState("");
  const [formatCode, setFormatCode] = useState<FormatCode>(FORMATS[0].code);
  const [message, setMessage] = useState("");
  const [hours, setHours] = useState<number>(RULES.hoursMin);
  const [offer, setOffer] = useState<number>(RULES.offerSuggested);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [now, setNow] = useState(0);
  const [query, setQuery] = useState("");
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const map = useMap();
  const places = useMapsLibrary("places");
  const format = FORMATS.find((item) => item.code === formatCode)!;
  const price = useMemo(() => priceOrder([formatCode], hours, offer), [formatCode, hours, offer]);
  const earliest = useMemo(() => new Date(Math.ceil((now + price.printReadyHours * 60 * 60 * 1000) / 60_000) * 60_000), [now, price.printReadyHours]);
  const earliestDate = localDate(earliest);
  const earliestTime = localTime(earliest);
  const selectedDate = date || earliestDate;
  const selectedTime = time || earliestTime;

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, [price.printReadyHours]);

  useEffect(() => {
    if (!places || query.trim().length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          locationBias: { center: { lat: PLACES.cafeAlmagro.lat, lng: PLACES.cafeAlmagro.lng }, radius: 20000 },
          language: "es",
          region: "ec",
        });
        if (cancelled) return;
        setPredictions(
          suggestions
            .map((item) => item.placePrediction)
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
            .map((item) => ({ placeId: item.placeId, description: item.text.text })),
        );
      } catch (err) {
        if (!cancelled) toast.error(friendlyError(err));
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [places, query]);

  const selectPlace = useCallback(async (prediction: PlacePrediction) => {
    if (!places) return;
    try {
      const place = new places.Place({ id: prediction.placeId });
      await place.fetchFields({ fields: ["location", "displayName"] });
      const location = place.location;
      if (!location) throw new Error("Ese lugar no tiene ubicación.");
      const next = { lat: location.lat(), lng: location.lng() };
      setCenter(next);
      setPlaceId(prediction.placeId);
      setPlaceName((place.displayName ?? prediction.description).slice(0, 120));
      setQuery(place.displayName ?? prediction.description);
      setPredictions([]);
      map?.panTo(next);
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }, [map, places]);

  const changeStep = (next: number) => {
    if (next === 2 && zoom < 17) {
      toast.error("Acerca el mapa para marcar el punto exacto");
      return;
    }
    setStep(next);
  };

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const startAt = new Date(`${selectedDate}T${selectedTime}:00`);
      if (!demo && (Number.isNaN(startAt.getTime()) || startAt < earliest)) {
        toast.error("Elige una hora que permita preparar el cartel");
        return;
      }
      const { data, error } = await createClient().rpc(DB.rpc.createOrder, {
        p_lat: center.lat,
        p_lng: center.lng,
        p_place_name: placeName || "Punto marcado en el mapa",
        p_address: placeId ? query : null,
        p_radius_m: RULES.radii[radiusKey],
        p_stand_hint: standHint === UI.standHints[2] ? standOther : standHint,
        p_message: message,
        p_format_codes: [formatCode],
        p_start_at: demo ? null : startAt.toISOString(), // en demo la base arranca ya
        p_hours: hours,
        p_offer_per_hour: offer,
        p_is_demo: demo,
      });
      if (error) throw error;
      const result = data as string | { id?: string; order_id?: string } | null;
      const id = typeof result === "string" ? result : result?.id ?? result?.order_id;
      if (!id) throw new Error("La respuesta no incluyó el identificador del pedido");
      router.push(ROUTES.track(id));
    } catch (error) {
      console.error("No se pudo crear el pedido", error);
      toast.error(friendlyError(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-kraft text-ink md:block">
      <section className="relative min-h-0 flex-1 md:absolute md:inset-0" aria-label="Mapa del punto de encuentro">
        <Map mapId={MAP_ID} defaultCenter={center} defaultZoom={zoom} gestureHandling="greedy" disableDefaultUI onCameraChanged={(event) => { setCenter(event.detail.center); setZoom(event.detail.zoom); }} className="h-full w-full" style={{ width: "100%", height: "100%" }}>
          <Circle center={center} radius={RULES.radii[radiusKey]} strokeColor="#ff3d8b" strokeOpacity={0.9} strokeWeight={2} fillColor="#ff3d8b" fillOpacity={0.15} clickable={false} />
        </Map>
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-full" aria-hidden="true">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-ink bg-target shadow-hard-sm"><span className="h-3 w-3 rounded-full bg-paper" /></div>
          <div className="mx-auto h-3 w-1 bg-ink" />
        </div>
        <div className="absolute left-4 top-4 z-20"><Brand /></div>
        <div className="absolute right-4 top-4 z-20 flex gap-2 md:right-6"><MyOrdersLink className="shadow-hard-sm" /><SignOutButton className="shadow-hard-sm" /></div>
        {step === 1 && <div className="absolute left-4 right-4 top-16 z-20 md:left-[calc(400px+2rem)] md:right-auto md:w-80">
          <label className="sr-only" htmlFor="place-search">{LABELS.search}</label>
          <input id="place-search" className="field shadow-hard" aria-label={LABELS.search} placeholder={LABELS.search} value={query} onChange={(event) => setQuery(event.target.value)} />
          {query.trim().length >= 2 && predictions.length > 0 && <ul className="mt-2 overflow-hidden rounded-xl border-2 border-ink bg-paper shadow-hard" role="listbox">{predictions.map((item) => <li key={item.placeId}><button type="button" className="w-full px-4 py-3 text-left hover:bg-kraft" onClick={() => selectPlace(item)}>{item.description}</button></li>)}</ul>}
        </div>}
      </section>

      <section className={`relative z-20 flex max-h-[70dvh] shrink-0 flex-col overflow-y-auto rounded-t-3xl border-t-[4px] border-ink bg-paper px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 md:absolute md:left-6 md:top-1/2 md:max-h-[calc(100dvh-3rem)] md:w-[400px] md:-translate-y-1/2 md:rounded-2xl md:border-[3px] md:p-6 md:shadow-hard ${step === 1 ? "min-h-[32dvh] md:min-h-0" : "min-h-[58dvh] md:min-h-0"}`}>
        <div className="mb-4 flex items-center justify-between">
          <p className="font-display text-sm font-bold uppercase tracking-wide">Paso {step} de 3</p>
          {step > 1 && <button className="btn-secondary min-h-12 px-4 py-2" type="button" onClick={() => changeStep(step - 1)}>Atrás</button>}
        </div>
        {step === 1 && <div className="space-y-4">
          <div><h1 className="font-display text-xl font-bold">¿Dónde debe estar el cartel?</h1><p className="mt-1 text-sm">Mueve el mapa hasta que el punto quede debajo del pin.</p></div>
          <div className="flex gap-2" aria-label="Radio de búsqueda">{(Object.keys(UI.radius) as Array<keyof typeof UI.radius>).map((key) => <button type="button" key={key} className={radiusKey === key ? "chip-on" : "chip"} onClick={() => setRadiusKey(key)}>{UI.radius[key]}</button>)}</div>
          <div><p className="mb-2 text-sm font-semibold">Cómo deben pararse</p><div className="flex flex-wrap gap-2">{UI.standHints.map((hint) => <button key={hint} type="button" className={standHint === hint ? "chip-on" : "chip"} onClick={() => setStandHint(hint)}>{hint}</button>)}</div>
            {standHint === UI.standHints[2] && <label className="mt-3 block"><span className="sr-only">{LABELS.standOther}</span><input className="field" aria-label={LABELS.standOther} value={standOther} onChange={(event) => setStandOther(event.target.value)} /></label>}
          </div>
          <p className="text-xs leading-5">{UI.standRule}</p>
          <button type="button" className="btn-primary min-h-12 w-full" onClick={() => changeStep(2)}>{UI.step1Cta}</button>
        </div>}

        {step === 2 && <div className="space-y-4">
          <div><h1 className="font-display text-xl font-bold">Diseña tu cartel</h1><p className="mt-1 text-sm">Elige el tamaño y escribe el mensaje.</p></div>
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 md:-mx-6 md:px-6">{FORMATS.map((item) => <button key={item.code} data-testid={TEST_IDS.formatCard(item.code)} type="button" onClick={() => setFormatCode(item.code)} className={`w-[82%] shrink-0 snap-center rounded-xl border-[3px] border-ink p-4 text-left ${formatCode === item.code ? "bg-sign shadow-hard" : "bg-paper"}`}><span className="font-display text-lg font-bold">{item.name}</span><span className="mt-1 block text-sm">{item.size} · {item.peopleMin} {item.peopleMin === 1 ? "persona" : "personas"}</span><span className="mt-3 block text-lg font-bold">${item.price.toFixed(2)}</span></button>)}</div>
          <label className="block"><span className="mb-2 block font-semibold">{LABELS.message}</span><input className="field" aria-label={LABELS.message} maxLength={RULES.messageMaxChars} value={message} onChange={(event) => setMessage(event.target.value)} /><span className="mt-1 block text-right text-xs">{message.length}/{RULES.messageMaxChars}</span></label>
          <div className="mx-auto w-full max-w-[280px] border-[3px] border-ink bg-sign px-4 py-3 text-center shadow-hard"><p className="min-h-12 break-words font-marker text-2xl">{message || "Tu mensaje aquí"}</p><div className="mt-2 flex justify-center gap-1" aria-label={`${format.peopleMin} personas`}>{Array.from({ length: format.peopleMin }, (_, index) => <Person key={index} />)}</div></div>
          <button type="button" className="btn-primary min-h-12 w-full" onClick={() => changeStep(3)}>{UI.step2Cta}</button>
        </div>}

        {step === 3 && <div className="space-y-4">
          <div><h1 className="font-display text-xl font-bold">Elige cuándo y cuánto ofrecer</h1><p className="mt-1 text-sm">El cartel estará listo desde: {earliest.toLocaleString("es-EC", { dateStyle: "short", timeStyle: "short" })}</p></div>
          <div className="grid grid-cols-2 gap-3"><label><span className="mb-1 block text-sm font-semibold">{LABELS.date}</span><input className="field px-2" type="date" aria-label={LABELS.date} min={earliestDate} value={selectedDate} onChange={(event) => setDate(event.target.value)} /></label><label><span className="mb-1 block text-sm font-semibold">{LABELS.time}</span><input className="field px-2" type="time" aria-label={LABELS.time} value={selectedTime} onChange={(event) => setTime(event.target.value)} /></label></div>
          <div><p className="mb-2 text-sm font-semibold">{LABELS.hours}</p><div className="flex gap-2">{Array.from({ length: RULES.hoursMax - RULES.hoursMin + 1 }, (_, index) => index + RULES.hoursMin).map((value) => <button type="button" key={value} className={hours === value ? "chip-on" : "chip"} onClick={() => setHours(value)}>{value} h</button>)}</div></div>
          <label className="block"><span className="flex justify-between text-sm font-semibold"><span>{LABELS.offer}</span><span>${offer}/h</span></span><input className="mt-3 w-full accent-ink" type="range" aria-label={LABELS.offer} min={RULES.offerMin} max={RULES.offerMax} step="1" value={offer} onChange={(event) => setOffer(Number(event.target.value))} /></label>
          <div className="space-y-1 border-t-2 border-ink pt-3 text-sm"><Line label="Impresión" value={price.print} /><Line label="Mano de obra" value={price.labor} /><Line label="Comisión (20 %)" value={price.commission} /><div className="flex justify-between pt-2 font-display text-lg font-bold"><span>Total</span><span data-testid={TEST_IDS.total}>${price.total.toFixed(2)}</span></div></div>
          <button type="button" className="btn-primary min-h-12 w-full" disabled={saving} onClick={submit}>{saving ? "Creando pedido…" : UI.payCta(price.total)}</button>
        </div>}
      </section>
    </main>
  );
}

function Person() {
  return <svg aria-hidden="true" viewBox="0 0 24 40" className="h-9 w-6 fill-ink"><circle cx="12" cy="5" r="4"/><path d="M8 11h8l2 12h-3l1 15h-4l-1-12-1 12H6l1-15H4z"/></svg>;
}

function Line({ label, value }: { label: string; value: number }) {
  return <div className="flex justify-between"><span>{label}</span><span>${value.toFixed(2)}</span></div>;
}

export function OrderFlow() {
  const params = useSearchParams();
  const demo = params.get("demo") === "1";
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const demoCenter = demo && Number.isFinite(lat) && Number.isFinite(lng) && params.has("lat") && params.has("lng") ? { lat, lng } : undefined;
  return <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!} libraries={["places", "geometry"]} language="es" region="EC"><MapsOrder demo={demo} demoCenter={demoCenter} /></APIProvider>;
}

function localDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function localTime(value: Date) {
  return `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
}
