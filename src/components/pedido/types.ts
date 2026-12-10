/** Columnas que el seguimiento lee (nombres del contrato; campos opcionales si la base aún no los tiene). */
export type Order = {
  id: string;
  message: string | null;
  radius_m: number | null;
  lat?: number | null;
  lng?: number | null;
  total?: number | null;
};

export type SlotStatus = "open" | "accepted" | "picked_up" | "on_site" | "done" | "failed";

export type Slot = {
  id: string;
  order_id: string;
  status: SlotStatus;
  created_at?: string;
  holder_name?: string | null;
  pickup_photo_path?: string | null;
  picked_up_at?: string | null;
  arrival_photo_path?: string | null;
  arrival_distance_m?: number | null;
  arrived_at?: string | null;
  penalty_pct?: number | null;
};

export type Check = {
  id: string;
  slot_id: string;
  status: "pending" | "passed" | "missed";
  due_at?: string | null;
  created_at?: string;
  submitted_at?: string | null;
  photo_path?: string | null;
  distance_m?: number | null;
};

export type Pos = { lat: number; lng: number; at: number };
