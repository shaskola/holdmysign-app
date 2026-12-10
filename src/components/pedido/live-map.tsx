"use client";
import { AdvancedMarker, Map, useMap } from "@vis.gl/react-google-maps";
import { useEffect } from "react";
import { MAP_ID, MapsProvider } from "@/components/app/maps-provider";
import type { Pos } from "./types";

function Circle({ center, radius }: { center: google.maps.LatLngLiteral; radius: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const c = new google.maps.Circle({
      map, center, radius,
      strokeColor: "#ff3d8b", strokeWeight: 3, fillColor: "#ff3d8b", fillOpacity: 0.15, clickable: false,
    });
    return () => c.setMap(null);
  }, [map, center, radius]);
  return null;
}

/** Mapa del lugar con el círculo rosado y la posición en vivo de cada cartelero. */
export function LiveMap({ center, radius, positions }: { center: google.maps.LatLngLiteral; radius: number; positions: Record<string, Pos> }) {
  return (
    <MapsProvider>
      <div className="h-56 w-full overflow-hidden rounded-[var(--radius-card)] border-[3px] border-ink">
        <Map mapId={MAP_ID} defaultCenter={center} defaultZoom={16} disableDefaultUI gestureHandling="cooperative">
          <Circle center={center} radius={radius} />
          {Object.entries(positions).map(([slotId, p], i) => (
            <AdvancedMarker key={slotId} position={p}>
              <span className="grid size-8 place-items-center rounded-full border-[3px] border-ink bg-sign font-display text-sm shadow-hard-sm">
                {i + 1}
              </span>
            </AdvancedMarker>
          ))}
        </Map>
      </div>
    </MapsProvider>
  );
}
