/** Convierte errores de API en mensajes breves en español, sin mostrar códigos internos. */
export function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("SLOT_TAKEN")) return "Ese puesto ya no está disponible. Actualiza el pedido e inténtalo de nuevo.";
  if (message.includes("NOT_AUTHENTICATED")) return "Tu sesión terminó. Vuelve a entrar para continuar.";
  if (message.includes("NOT_YOUR_SLOT")) return "No tienes permiso para cambiar este puesto.";
  if (message.includes("INVALID_STEP")) return "Este puesto cambió y ya no admite esa acción.";
  if (message.includes("PHOTO_MISSING")) return "No encontramos la foto. Vuelve a cargarla e inténtalo de nuevo.";
  return "No se pudo completar la acción. Inténtalo de nuevo.";
}
