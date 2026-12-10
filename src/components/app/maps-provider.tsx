"use client";
import { APIProvider } from "@vis.gl/react-google-maps";

export const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID!;

/** Proveedor de Google Maps con la llave pública y Places cargado. */
export function MapsProvider({ children }: { children: React.ReactNode }) {
  return (
    <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!} libraries={["places", "geometry"]} language="es" region="EC">
      {children}
    </APIProvider>
  );
}
