"use client";

import { useEffect, useState } from "react";
import { AdvancedMarker, Map } from "@vis.gl/react-google-maps";
import { toast } from "sonner";
import { BackHeader } from "@/components/app/back-header";
import { MAP_ID, MapsProvider } from "@/components/app/maps-provider";
import { createClient } from "@/lib/supabase/client";
import { DB, friendlyError, PLACES } from "@/lib/contract";

type HolderPosition = { lat: number; lng: number };

function CoverageMap() {
  const [positions, setPositions] = useState<HolderPosition[]>([]);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function refresh() {
      const { data, error } = await supabase.rpc(DB.rpc.coverage);
      if (!active) return;
      if (error) {
        setPositions([]);
        toast.error(friendlyError(error));
        return;
      }

      const rows = (data ?? []) as HolderPosition[];
      setPositions(rows.filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lng)));
    }

    void refresh();
    const interval = window.setInterval(() => void refresh(), 15_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="relative h-[100svh] min-h-[480px] w-full flex-1">
      <Map
        mapId={MAP_ID}
        defaultCenter={{ lat: PLACES.cafeAlmagro.lat, lng: PLACES.cafeAlmagro.lng }}
        defaultZoom={14}
        className="h-full w-full"
        style={{ width: "100%", height: "100%" }}
      >
        {positions.map((position, index) => (
          <AdvancedMarker key={`${position.lat}-${position.lng}-${index}`} position={position}>
            <span className="grid size-8 place-items-center rounded-full border-[3px] border-ink bg-sign font-display text-sm shadow-hard-sm">{index + 1}</span>
          </AdvancedMarker>
        ))}
      </Map>
      <div className="absolute inset-x-0 top-0 px-4 pt-4">
        <div className="app-column">
          <BackHeader />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-4 bottom-6 mx-auto max-w-md rounded-[var(--radius-card)] border-[3px] border-ink bg-paper px-5 py-4 text-center font-display text-lg shadow-hard">
        {positions.length} {positions.length === 1 ? "cartelero disponible cerca" : "carteleros disponibles cerca"}
      </div>
    </div>
  );
}

export default function CoveragePage() {
  return (
    <main className="flex min-h-[100svh] flex-1">
      <MapsProvider>
        <CoverageMap />
      </MapsProvider>
    </main>
  );
}
