import { checkBotId } from "botid/server";

/**
 * BotID solo puede verificar dentro de Vercel (necesita el token OIDC y el contexto de la
 * petición). VERCEL=1 lo inyecta la plataforma en el entorno del servidor; no lo controla el
 * cliente. Fuera de Vercel (dev, tests, `next start` en CI) se fuerza el veredicto "humano"
 * sin llamar a la API de Vercel; así no depende de NODE_ENV, que en `next start` es
 * "production" y haría fallar checkBotId por falta de VERCEL_OIDC_TOKEN.
 */
const outsideVercel = () => process.env.VERCEL !== "1";

/**
 * Devuelve una respuesta 403 si la petición es de un bot (null si puede continuar).
 * Falla abierta ante errores de infraestructura de BotID: las rutas conservan su rate limit,
 * validación de origen y honeypot, y un fallo del proveedor no debe bloquear a las personas.
 */
export async function rejectBot(headers?: HeadersInit): Promise<Response | null> {
  try {
    const verdict = await checkBotId(
      outsideVercel() ? { developmentOptions: { isDevelopment: true, bypass: "HUMAN" } } : undefined,
    );
    if (!verdict.isBot) return null;
    return Response.json(
      { error: "No pudimos verificar que eres una persona. Recarga la página e intenta de nuevo." },
      { status: 403, headers },
    );
  } catch (error) {
    console.error("[botid] No se pudo verificar la petición:", error instanceof Error ? error.message : "desconocido");
    return null;
  }
}
