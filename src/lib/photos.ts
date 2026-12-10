"use client";
import { DB } from "@/lib/contract";
import { createClient } from "@/lib/supabase/client";

/** Sube una foto al bucket en {uid}/{slotId}/{kind}-{ts}.jpg y devuelve la ruta. */
export async function uploadPhoto(file: File, slotId: string, kind: "pickup" | "arrival" | "check") {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Tu sesión expiró. Vuelve a entrar.");
  const path = `${data.user.id}/${slotId}/${kind}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(DB.storageBucket).upload(path, file, { contentType: file.type || "image/jpeg" });
  if (error) throw error;
  return path;
}

/** URL firmada de una foto (1 h). */
export async function photoUrl(path: string) {
  const { data, error } = await createClient().storage.from(DB.storageBucket).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
