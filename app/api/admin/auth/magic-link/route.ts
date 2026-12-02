import { after, NextRequest } from "next/server";
import { rejectBot } from "@/lib/bot-protection";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import {
  hasJsonContentType,
  isSameOriginRequest,
  readJsonBodyWithLimit,
  RequestBodyError,
} from "@/lib/request-security";
import { createSupabaseAdminClient, createSupabasePublicServerClient } from "@/lib/supabase/server";
import { getConfiguredAdminEmails } from "@/lib/supabase/config";
import { getAdminAuthCallbackUrl } from "@/lib/admin-auth-redirect";

const MAX_BODY_BYTES = 1_000;

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return new Response(null, { status: 403 });
  if (!hasJsonContentType(request)) return new Response(null, { status: 415 });
  // El veredicto de BotID no depende del correo, así que un 403 aquí no revela si existe.
  const botResponse = await rejectBot();
  if (botResponse) return botResponse;

  const ip = getClientIp(request);
  if (!(await rateLimit(`admin-magic-link:${ip}`, 5, 15 * 60_000, { failClosed: true }))) {
    return Response.json({ error: "Espera unos minutos antes de solicitar otro enlace." }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await readJsonBodyWithLimit(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const email = typeof raw === "object" && raw !== null && "email" in raw && typeof raw.email === "string"
    ? raw.email.trim().toLowerCase()
    : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return Response.json({ error: "Escribe un correo válido." }, { status: 400 });
  }

  const supabase = createSupabasePublicServerClient();
  const adminClient = createSupabaseAdminClient();
  if (!supabase || !adminClient) {
    return Response.json({ error: "Supabase todavía no está configurado." }, { status: 503 });
  }

  // Límite por correo: se responde igual para no revelar si el correo existe ni si se alcanzó el tope.
  if (!(await rateLimit(`admin-magic-link-email:${email}`, 3, 15 * 60_000, { failClosed: true }))) {
    return Response.json({ ok: true });
  }

  // La consulta de autorización y el envío ocurren después de responder, de modo que
  // correos autorizados y no autorizados tienen la misma respuesta y latencia.
  after(async () => {
    try {
      const configured = getConfiguredAdminEmails().has(email);
      const { data: member } = configured
        ? { data: null }
        : await adminClient.from("admin_members").select("active").eq("email", email).eq("active", true).maybeSingle();
      if (!configured && !member?.active) return;

      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: getAdminAuthCallbackUrl(), shouldCreateUser: true },
      });
      if (error) console.error("[admin-auth] No se pudo enviar el enlace:", error.message);
    } catch (error) {
      console.error("[admin-auth] Fallo al procesar el enlace:", error instanceof Error ? error.message : "desconocido");
    }
  });

  return Response.json({ ok: true });
}
