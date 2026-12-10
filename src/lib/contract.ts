/**
 * CONTRATO ÚNICO de HoldMySign.
 * Pantallas, base de datos y prueba e2e leen de aquí. Si un texto cambia, cambia SÓLO aquí.
 * Los textos entre comillas del brief del dueño van EXACTOS: la prueba los busca.
 */

// ---------- Textos exactos de la interfaz ----------
export const UI = {
  appName: "HoldMySign",
  // Login / puertas
  doorClient: "Quiero un cartel",
  doorHolder: "Quiero hacer dinero",
  signIn: "Entrar",
  signOut: "Salir",
  signOutLabel: "Cerrar sesión",
  myOrders: "Mis pedidos",
  myOrdersShort: "Pedidos",
  newOrder: "Pedir un cartel",
  signUp: "Crear cuenta",
  google: "Continuar con Google",
  welcomeDone: "Listo, a trabajar",
  // Pedido (cliente)
  step1Cta: "Elegir el cartel",
  step2Cta: "Elegir hora y pagar",
  payCta: (total: number) => `Pagar $${total.toFixed(2)} (simulado)`,
  radius: { door: "Puerta", block: "Cuadra", zone: "Zona" },
  standHints: ["Frente a la puerta", "En la esquina", "Otra"],
  standRule: "Desde la acera o espacio público, sin entrar al local ni bloquear la puerta.",
  // Cartelero
  enablePush: "Activar notificaciones",
  available: "Estoy disponible",
  acceptSlot: "Aceptar puesto",
  slotTaken: "Uy, alguien fue más rápido",
  pickedUp: "Ya recogí el cartel",
  arrived: "Ya llegué",
  tooFar: (distance: number, radius: number) =>
    `Estás a ${Math.round(distance)} m del punto. Acércate a ${radius} m.`,
  simulateRoute: "Simular recorrido", // sólo con ?demo=1
  checkPushTitle: "📸 Foto de control: tienes 5 minutos",
  checkTitle: "Foto de control",
  checkCta: "Tomar foto de control",
  // Seguimiento (cliente)
  trackSearching: "Buscando carteleros…",
  trackOnTheWay: "En camino",
  trackOnSiteCount: (n: number, total: number) => `${n} de ${total} en el lugar`,
  trackAllOnSite: "¡Están en el lugar!",
  verified: "✓ Verificado",
  slotSteps: ["Aceptado", "Recogido", "En el lugar", "Listo"],
  // Extras
  qrCall: "Escanéame y haz dinero con tu primer cartel",
} as const;

export const ERRORS: Record<string, string> = {
  NOT_AUTHENTICATED: "Inicia sesión para continuar.",
  WRONG_ROLE: "Esta acción no está disponible para tu cuenta.",
  INVALID_ROLE: "Elige un tipo de cuenta válido.",
  ROLE_ALREADY_SET: "Tu tipo de cuenta ya está configurado.",
  NO_FORMATS: "Elige al menos un formato de cartel.",
  INVALID_FORMAT: "Uno de los formatos seleccionados no es válido.",
  INVALID_HOURS: "Elige una cantidad de horas válida.",
  INVALID_OFFER: "La oferta por hora no es válida.",
  INVALID_RADIUS: "El radio de búsqueda no es válido.",
  INVALID_MESSAGE: "Revisa el mensaje del cartel.",
  INVALID_LOCATION: "El punto elegido no es válido.",
  TOO_MANY_PEOPLE: "Este pedido requiere demasiadas personas.",
  START_TOO_SOON: "El cartel no estará listo a esa hora. Elige una hora posterior.",
  PUSH_REQUIRED: "Activa las notificaciones para ponerte disponible.",
  SLOT_NOT_FOUND: "No encontramos ese puesto.",
  SLOT_TAKEN: UI.slotTaken,
  ALREADY_IN_ORDER: "Ya estás en este pedido.",
  NOT_YOUR_SLOT: "Este puesto no pertenece a tu cuenta.",
  INVALID_STEP: "Primero completa el paso anterior.",
  PHOTO_MISSING: "La foto no se subió. Vuelve a tomarla.",
  NOT_YOUR_CHECK: "Este control no pertenece a tu puesto.",
  CHECK_CLOSED: "El tiempo para este control terminó.",
  CHECK_EXPIRED: "El tiempo para este control terminó.",
  NOT_YOUR_ORDER: "Este pedido no es tuyo.",
  SLOT_CLOSED: "Este puesto ya terminó o fue cancelado.",
  ORDER_CLOSED: "Este pedido ya terminó o fue cancelado.",
  ALREADY_REVIEWED: "Ya revisaste esta foto.",
  INVALID_DECISION: "Elige aprobar o pedir otra foto.",
  INVALID_KIND: "No encontramos esa foto.",
  NOT_DEV: "Esta herramienta es sólo para cuentas de prueba.",
  GPS_DENIED: "Activa la ubicación para confirmar que llegaste.",
  GPS_UNAVAILABLE: "Activa la ubicación para confirmar que llegaste.",
  INVALID_LOGIN_CREDENTIALS: "Correo o contraseña incorrectos.",
  USER_ALREADY_REGISTERED: "Ese correo ya tiene cuenta. Toca Entrar.",
  PASSWORD_TOO_SHORT: "La contraseña debe tener al menos 6 caracteres.",
  PERMISSION_DENIED: "No tienes permiso para hacer eso.",
};

export function friendlyError(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err && "name" in err && err.name === "GeolocationPositionError") {
    const code = (err as { code?: unknown }).code;
    if (code === 1) return ERRORS.GPS_DENIED;
    if (code === 2 || code === 3) return ERRORS.GPS_UNAVAILABLE;
  }

  const message = typeof err === "string"
    ? err
    : typeof err === "object" && err !== null && "message" in err && typeof err.message === "string"
      ? err.message
      : "";
  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) return ERRORS.INVALID_LOGIN_CREDENTIALS;
  if (normalized.includes("user already registered")) return ERRORS.USER_ALREADY_REGISTERED;
  if (normalized.includes("password should be at least 6 characters")) return ERRORS.PASSWORD_TOO_SHORT;
  if (normalized.includes("permission denied")) return ERRORS.PERMISSION_DENIED;

  for (const [code, friendlyMessage] of Object.entries(ERRORS)) {
    if (message.includes(code)) return friendlyMessage;
  }
  // Mensajes propios de la app ya escritos en español (sin códigos): se muestran tal cual.
  if (message && !/\b[A-Z][A-Z_]{3,}\b/.test(message) && /[áéíóúñ¿¡]|\b(tu|el|la|los|las|de|que|para|una?)\b/i.test(message)) return message;
  return "Algo salió mal. Inténtalo de nuevo.";
}

// ---------- Rutas ----------
export const ROUTES = {
  home: "/",
  login: "/login", // ?rol=cliente | ?rol=cartelero
  welcome: "/bienvenida", // cartelero que entró con Google: nombre y teléfono
  order: "/pedir",
  myOrders: "/pedidos",
  track: (orderId: string) => `/pedido/${orderId}`,
  holder: "/cartelero",
  holderSlot: (slotId: string) => `/cartelero/puesto/${slotId}`,
  coverage: "/cobertura",
  qr: "/qr",
} as const;

// ---------- Lugares de la demo (números tal cual) ----------
export const PLACES = {
  cafeAlmagro: { name: "Café Almagro", address: "Av. Umiña 2, Manta", lat: -0.94576, lng: -80.74461 },
  printCentro: { name: "Imprenta Aliada Centro", lat: -0.9473, lng: -80.7225 },
  printUmina: { name: "Imprenta Aliada Umiña", lat: -0.956, lng: -80.742 },
} as const;

// ---------- Formatos ----------
export const FORMATS = [
  { code: "hand", name: "Cartel de mano", size: "42 × 60 cm", peopleMin: 1, peopleMax: 1, price: 8, printHours: 1 },
  { code: "handle", name: "Cartel con mango", size: "60 × 90 cm", peopleMin: 1, peopleMax: 1, price: 15, printHours: 2 },
  { code: "large", name: "Cartel grande", size: "100 × 150 cm", peopleMin: 2, peopleMax: 2, price: 30, printHours: 4 },
  { code: "banner", name: "Banner largo", size: "300 × 80 cm", peopleMin: 2, peopleMax: 2, price: 40, printHours: 24 },
  { code: "giant", name: "Pancarta gigante", size: "500 × 100 cm", peopleMin: 3, peopleMax: 4, price: 70, printHours: 48 },
] as const;
export type FormatCode = (typeof FORMATS)[number]["code"];

// ---------- Reglas de negocio ----------
export const RULES = {
  maxPeoplePerOrder: 5,
  messageMaxChars: 40,
  hoursMin: 1,
  hoursMax: 4,
  offerSuggested: 10,
  offerMin: 5,
  offerMax: 30,
  commission: 0.2,
  radii: { door: 20, block: 50, zone: 100 }, // metros
  gpsToleranceM: 15,
  liveLocationEverySec: 5, // sólo broadcast, no se guarda
  checkEveryMinMinutes: 10,
  checkEveryMaxMinutes: 15,
  checkWindowMinutes: 5,
  demoCheckEverySec: 60,
  demoCheckWindowSec: 60,
  penaltyFirstMiss: 0.25, // segundo control perdido = pierde todo, puesto incumplido, reembolso
} as const;

/** Total = impresión + (horas × oferta × personas), + 20 %. Ejemplo exacto: grande, 2 h, $10 → (30 + 40) × 1.2 = 84 */
export function priceOrder(formatCodes: FormatCode[], hours: number, offerPerHour: number) {
  const fs = formatCodes.map((c) => FORMATS.find((f) => f.code === c)!);
  const print = fs.reduce((s, f) => s + f.price, 0);
  const people = fs.reduce((s, f) => s + f.peopleMin, 0);
  const labor = hours * offerPerHour * people;
  const subtotal = print + labor;
  const commission = Math.round(subtotal * RULES.commission * 100) / 100;
  const printReadyHours = Math.max(...fs.map((f) => f.printHours)); // manda el más lento
  return { print, labor, people, subtotal, commission, total: subtotal + commission, printReadyHours };
}

// ---------- Base de datos (nombres exactos) ----------
export const DB = {
  tables: {
    profiles: "profiles", // id = auth.users.id, role 'client'|'holder', full_name, phone
    printShops: "print_shops",
    signFormats: "sign_formats",
    orders: "orders", // is_demo, location geography, radius_m, stand_hint, message, start_at, hours, offer_per_hour, total…
    orderSigns: "order_signs", // formatos de cada pedido
    orderSlots: "order_slots", // un puesto por persona; status open|accepted|picked_up|on_site|done|failed
    slotChecks: "slot_checks", // controles de foto; status pending|passed|missed
    holderStatus: "holder_status", // available, notifications_enabled, ubicación APROXIMADA
    pushSubscriptions: "push_subscriptions",
  },
  rpc: {
    setRole: "set_role", // (p_role, p_full_name, p_phone) — sólo una vez; ROLE_ALREADY_SET si cambia
    // (p_place_name, p_address, p_lat, p_lng, p_radius_m 20|50|100, p_stand_hint, p_message, p_format_codes[],
    //  p_hours, p_offer_per_hour, p_start_at?, p_is_demo?) → { order_id, total, start_at }
    createOrder: "create_order",
    setAvailability: "set_availability", // (p_available, p_lat?, p_lng?) — PUSH_REQUIRED sin notificaciones
    // (p_lat, p_lng) → filas { order_id, slot_id (primer puesto libre), distance_m, payout, open_slots, formats, print_shop_*… }
    nearbyOrders: "nearby_orders",
    acceptSlot: "accept_slot", // (p_slot_id) atómico; error 'SLOT_TAKEN' → "Uy, alguien fue más rápido"
    confirmPickup: "confirm_pickup", // (p_slot_id, p_photo_path) — exige foto subida
    confirmArrival: "confirm_arrival", // (p_slot_id, p_lat, p_lng, p_photo_path) → { ok, distance_m, radius_m }
    submitCheck: "submit_check", // (p_check_id, p_lat, p_lng, p_photo_path) → igual que llegada
    processChecks: "process_checks", // pg_cron cada 5 s: crea controles, marca perdidos, penaliza (no se llama desde la app)
    coverage: "coverage_public", // () → [{ lat, lng }] carteleros disponibles, aproximado ~1 km; también sin sesión
  },
  // Errores de RPC (error.message): NOT_AUTHENTICATED, WRONG_ROLE, INVALID_ROLE, ROLE_ALREADY_SET, NO_FORMATS,
  // INVALID_FORMAT, INVALID_HOURS, INVALID_OFFER, INVALID_RADIUS, INVALID_MESSAGE, INVALID_LOCATION, TOO_MANY_PEOPLE,
  // START_TOO_SOON, PUSH_REQUIRED, SLOT_NOT_FOUND, SLOT_TAKEN, ALREADY_IN_ORDER, NOT_YOUR_SLOT, INVALID_STEP,
  // PHOTO_MISSING, NOT_YOUR_CHECK, CHECK_CLOSED, CHECK_EXPIRED.
  // Escritura directa permitida: push_subscriptions (propias: endpoint, p256dh, auth) y profiles.full_name/phone.
  storageBucket: "photos", // ruta: {user_id}/{slot_id}/{kind}-{timestamp}.jpg
  edgeFunctions: { sendPush: "send-push" },
  realtime: {
    liveLocationChannel: (orderId: string) => `order-live:${orderId}`, // broadcast, evento "pos"
  },
} as const;

// ---------- Puertos locales (la llave de Google sólo acepta 3000-3012) ----------
export const PORTS = { pm: 3000, base: 3001, screens: 3002, screensAgents: [3003, 3004, 3005], pitch: 3006, e2e: 3010 } as const;

// ---------- Etiquetas de campos (aria-label / <label> exactos; la prueba los usa) ----------
export const LABELS = {
  email: "Correo",
  password: "Contraseña",
  fullName: "Nombre",
  phone: "Teléfono",
  search: "Buscar un lugar",
  message: "Mensaje del cartel",
  standOther: "Cómo quieres que se paren",
  date: "Fecha",
  time: "Hora",
  hours: "Horas",
  offer: "Tu oferta por hora",
  photo: "Foto", // <input type="file" accept="image/*" capture="environment" aria-label="Foto">
} as const;

// ---------- Ganchos de prueba (data-testid exactos) ----------
export const TEST_IDS = {
  total: "order-total", // texto del total, ej. "$84.00"
  formatCard: (code: string) => `format-${code}`,
  slotRow: (index: number) => `slot-row-${index}`, // fila por persona en el seguimiento
  slotStatus: (index: number) => `slot-status-${index}`, // data-status = open|accepted|picked_up|on_site|done|failed
  trackTitle: "track-title",
  orderCard: "nearby-order", // tarjeta en la lista del cartelero
  checkRow: "check-row", // fila de control en el seguimiento; data-status = pending|passed|missed
  penalty: "slot-penalty", // aparece cuando hay penalización (texto con el %)
} as const;

/**
 * Modo demo (?demo=1):
 * - /pedir?demo=1&lat=..&lng=.. centra el mapa en ese punto con zoom 18 (para la prueba) y crea el pedido con is_demo = true.
 * - En el cartelero, si el navegador no tiene servicio push (p. ej. Chromium de pruebas), "Activar notificaciones"
 *   igual marca notifications_enabled y muestra un aviso. En celulares reales se exige la suscripción.
 * - Botón "Simular recorrido".
 */

// ---------- Revisión de fotos por el cliente (pedido del dueño) ----------
// Cada foto (recogida, llegada, control) tiene review_status: pending | approved | rejected | reported.
// "✓ Verificado" sigue significando que la BASE validó foto + distancia. La aprobación del cliente es aparte.
export const REVIEW_UI = {
  approve: "Aprobar foto",
  reject: "Pedir otra foto",
  rejectReasonLabel: "¿Qué está mal?", // texto opcional al pedir otra
  report: "Reportar foto falsa",
  reportConfirm: "Sí, reportar y cancelar puesto",
  cancelSlot: "Cancelar este puesto",
  cancelOrder: "Cancelar todo el pedido",
  approvedBadge: "Aprobada por ti",
  rejectedBadge: "Pediste otra foto",
  reportedBadge: "Reportada",
  // Lo que ve el cartelero
  holderRejected: (note?: string) => `El cliente pidió otra foto${note ? `: ${note}` : "."}`,
  holderReported: "El cliente reportó tu foto. El puesto fue cancelado.",
  holderCancelled: "El cliente canceló este puesto.",
  pushRejected: "📸 El cliente pidió otra foto",
  pushCancelled: "❌ Tu puesto fue cancelado",
} as const;

export const REVIEW_DB = {
  // Todas security definer; sólo el cliente dueño del pedido.
  reviewPhoto: "review_photo", // (p_slot_id uuid, p_kind 'pickup'|'arrival'|'check', p_check_id uuid null, p_decision 'approve'|'reject', p_note text null)
  // reject: pickup → puesto vuelve a 'accepted'; arrival → vuelve a 'picked_up'; check → el control vuelve a 'pending' con nueva ventana. Avisa al cartelero por push.
  reportSlot: "report_slot", // (p_slot_id uuid, p_reason text) → foto 'reported', puesto 'failed' (cancel_reason 'reported'), pago 0, reembolso al cliente de ese puesto. Avisa por push.
  cancelSlot: "cancel_slot", // (p_slot_id uuid) → puesto 'cancelled' (si no estaba aceptado, simplemente se cierra), reembolso proporcional.
  cancelOrder: "cancel_order", // (p_order_id uuid) → todos los puestos no terminados 'cancelled', pedido 'cancelled', reembolso.
  // Todas devuelven { ok: true } (report/cancel también { refund }).
  // Columnas: order_slots.pickup_review_status|_note|_reviewed_at, arrival_review_status|_note|_reviewed_at, cancel_reason
  //   ('reported' | 'client_cancelled'); slot_checks.review_status|review_note|reviewed_at.
  //   review_status: null (sin foto) | 'pending' | 'approved' | 'rejected' | 'reported'.
  // Errores: NOT_YOUR_ORDER, SLOT_CLOSED, ORDER_CLOSED, PHOTO_MISSING, ALREADY_REVIEWED, INVALID_STEP,
  //   INVALID_DECISION, INVALID_KIND. Al pedir otra foto, la foto se borra del puesto/control (photo_path null).
} as const;

export const REVIEW_TEST_IDS = {
  photoCard: "photo-card", // data-kind = pickup|arrival|check, data-review = pending|approved|rejected|reported
} as const;

// ---------- Herramientas de desarrollo (sólo cuentas en private.dev_users; hoy: la del dueño) ----------
export const DEV_UI = {
  panelTitle: "🛠 Herramientas de prueba",
  triggerCheck: "Lanzar foto de control ahora",
  expireCheck: "Vencer el control pendiente",
  advance: (min: number) => `Adelantar ${min} min`,
  makeDemo: "Controles cada minuto",
  skipPrint: "Cartel impreso ya",
} as const;

export const DEV_DB = {
  // Todas security definer; fallan con 'NOT_DEV' si auth.uid() no está en private.dev_users.
  isDev: "dev_is_dev", // () → boolean
  triggerCheck: "dev_trigger_check", // (p_slot_id uuid) → crea un control pendiente ya y manda el push
  expireCheck: "dev_expire_check", // (p_slot_id uuid) → vence el control pendiente ahora (process_checks lo marca perdido y penaliza)
  advance: "dev_advance_order", // (p_order_id uuid, p_minutes int) → corre hacia atrás start_at / due_at / deadlines para simular que pasó el tiempo
  makeDemo: "dev_set_demo", // (p_order_id uuid, p_demo boolean) → controles cada 60 s con ventana de 60 s
  skipPrint: "dev_skip_print", // (p_order_id uuid) → el pedido puede empezar ya aunque el cartel "no esté impreso"
  // Sólo sobre pedidos propios del dev (si no: NOT_YOUR_ORDER). Devuelven { ok, ... }:
  // trigger → { check_id, created } (si ya hay uno pendiente, created=false); expire → { check_id } (NO_PENDING_CHECK);
  // advance → { start_at } (p_minutes 1–240, si no INVALID_MINUTES); set_demo → { is_demo }; skip_print → { start_at }.
  // trigger y expire exigen un puesto 'on_site' (INVALID_STEP). La cuenta dev se lee del Vault ('dev_user_email').
} as const;
