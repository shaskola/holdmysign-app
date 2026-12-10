import { NextResponse, type NextRequest } from "next/server";
import { ROUTES } from "@/lib/contract";
import { homeFor, roleOf } from "@/lib/role";
import { createClient } from "@/lib/supabase/server";

/** Regreso de Google: canjea el código por sesión y manda a la parte de su rol. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const rol = searchParams.get("rol") === "cartelero" ? "cartelero" : "cliente";
  if (!code) return NextResponse.redirect(`${origin}${ROUTES.login}?rol=${rol}`);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}${ROUTES.login}?rol=${rol}&error=google`);
  const role = roleOf(data.user);
  const to = role ? homeFor(role) : `${ROUTES.welcome}?rol=${rol}`;
  return NextResponse.redirect(`${origin}${to}`);
}
