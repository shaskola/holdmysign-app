"use client";

import { AdvancedMarker, Circle, Map } from "@vis.gl/react-google-maps";
import { MapsProvider, MAP_ID } from "@/components/app/maps-provider";

type Point = { lat: number; lng: number };

export function SlotMap({ destination, radius, shop, position, showPosition }: { destination: Point; radius: number; shop: (Point & { name?: string }) | null; position: Point; showPosition: boolean }) {
  return <div className="h-72 overflow-hidden rounded-2xl border-[3px] border-ink shadow-hard">
    <MapsProvider>
      <Map mapId={MAP_ID} defaultCenter={destination} defaultZoom={15} gestureHandling="greedy" disableDefaultUI className="h-full w-full">
        <Circle center={destination} radius={radius} fillColor="#ff3d8b" fillOpacity={0.2} strokeColor="#ff3d8b" strokeWeight={3} />
        <AdvancedMarker position={destination} title="Lugar del puesto" />
        {shop?.lat != null && shop.lng != null && <AdvancedMarker position={{ lat: shop.lat, lng: shop.lng }} title={shop.name || "Imprenta"} />}
        {showPosition && <AdvancedMarker position={position} title="Tu ubicación" />}
      </Map>
    </MapsProvider>
  </div>;
}
