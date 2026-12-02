import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseConfig } from "@/lib/supabase/config";

/**
 * Refresca la sesión de Supabase. `requestHeaders` permite reenviar al render cabeceras
 * extra de la petición (p. ej. x-nonce y la CSP con nonce que Next lee para firmar sus scripts).
 */
export async function refreshSupabaseSession(request: NextRequest, requestHeaders?: Headers) {
  const next = () => NextResponse.next({ request: requestHeaders ? { headers: requestHeaders } : request });

  const config = getPublicSupabaseConfig();
  if (!config) return next();

  let response = next();
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const cookie of cookiesToSet) request.cookies.set(cookie.name, cookie.value);
        // request.cookies.set reescribe la cabecera cookie de la petición original;
        // la copia con cabeceras extra debe recibirla para que el render vea la sesión renovada.
        if (requestHeaders) requestHeaders.set("cookie", request.headers.get("cookie") ?? "");
        response = next();
        for (const cookie of cookiesToSet) response.cookies.set(cookie.name, cookie.value, cookie.options);
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}
