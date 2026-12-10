/** Columnas que el seguimiento lee (nombres del contrato; campos opcionales si la base aún no los tiene). */
export type Order = {
  id: string;
  message: string | null;
  radius_m: number | null;
  lat?: number | null;
  lng?: number | null;
  total?: number | null;
};

export type ReviewStatus = "pending" | "approved" | "rejected" | "reported";
export type SlotStatus = "open" | "accepted" | "picked_up" | "on_site" | "done" | "failed" | "cancelled";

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
  on_site_at?: string | null;
  penalty_pct?: number | null;
  pickup_review_status?: ReviewStatus | null;
  pickup_review_note?: string | null;
  arrival_review_status?: ReviewStatus | null;
  arrival_review_note?: string | null;
  cancel_reason?: string | null;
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
  review_status?: ReviewStatus | null;
  review_note?: string | null;
};

export type Pos = { lat: number; lng: number; at: number };
