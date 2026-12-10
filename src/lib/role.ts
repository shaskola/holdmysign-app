import type { User } from "@supabase/supabase-js";
import { ROUTES } from "@/lib/contract";

export type Role = "client" | "holder";

/** Rol guardado en user metadata al crear la cuenta (o por set_role). */
export function roleOf(user: User | null | undefined): Role | null {
  const r = user?.user_metadata?.role;
  return r === "client" || r === "holder" ? r : null;
}

export function homeFor(role: Role | null) {
  if (role === "holder") return ROUTES.holder;
  if (role === "client") return ROUTES.order;
  return ROUTES.welcome;
}
