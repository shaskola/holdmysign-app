import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ROUTES } from "@/lib/contract";
import { homeFor, roleOf } from "@/lib/role";

/** Refresca la sesión de Supabase y separa las zonas de cliente y cartelero. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const path = request.nextUrl.pathname;
  const isClientZone = path.startsWith(ROUTES.order) || path.startsWith("/pedido/") || path === ROUTES.myOrders;
  const isHolderZone = path.startsWith(ROUTES.holder);
  const isWelcome = path.startsWith(ROUTES.welcome);

  const redirect = (to: string) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    if (to !== ROUTES.login) url.search = "";
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!user && (isClientZone || isHolderZone || isWelcome)) {
    const url = request.nextUrl.clone();
    url.pathname = ROUTES.login;
    url.search = `?rol=${isHolderZone ? "cartelero" : "cliente"}&next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (user) {
    const role = roleOf(user);
    if (!role && (isClientZone || isHolderZone)) return redirect(ROUTES.welcome);
    if (role === "client" && isHolderZone) return redirect(ROUTES.order);
    if (role === "holder" && isClientZone) return redirect(ROUTES.holder);
    if (path === ROUTES.login) return redirect(homeFor(role));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
