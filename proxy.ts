import type { NextRequest } from "next/server";
import { buildContentSecurityPolicy } from "@/lib/content-security-policy.mjs";
import { refreshSupabaseSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // /admin es dinámico (lee cookies de sesión), así que admite CSP con nonce por petición:
  // sin 'unsafe-inline' en script-src. Next lee la CSP de la petición para añadir el nonce
  // a sus scripts inline y de framework. next.config.mjs excluye /admin de la CSP global
  // para que la respuesta lleve una sola cabecera.
  // Sin 'strict-dynamic': con él el navegador ignora 'self' y bloquearía /theme.js (script del
  // root layout, que no puede recibir nonce sin volver dinámico todo el sitio).
  const nonce = btoa(crypto.randomUUID());
  const csp = buildContentSecurityPolicy({ nonce });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = await refreshSupabaseSession(request, requestHeaders);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
