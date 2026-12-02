import { getPublishedRouteData } from "@/lib/route-repository";

// Igual que cachePublicData(..., 300) en lib/public-data-cache.ts: una edición
// fuera del panel tarda como mucho 5 min en verse. Publicar desde /admin ya
// invalida esta ruta al instante con revalidatePath("/api/rutas-polyline").
export const revalidate = 300;

export async function GET() {
  const bundle = await getPublishedRouteData();
  const routes = bundle.routes;

  if (!Array.isArray(routes) || routes.length === 0) {
    console.error("[GET /api/rutas-polyline] rutas_produccion_final.json is empty or invalid");
    return new Response(JSON.stringify({ error: "Route data unavailable" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  // El cliente no usa `verified`; se omite para aligerar el payload.
  const payload = routes.map(({ verified: _verified, ...rest }) => rest);
  const body = JSON.stringify(payload);
  // ETag explícito: el service worker revalida con `cache: "no-cache"` y, si los
  // datos no cambiaron, el CDN responde 304 sin volver a mandar cientos de KB.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const etag = `"${Buffer.from(digest).toString("base64url").slice(0, 27)}"`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=86400",
      ETag: etag,
      "X-UruGo-Data-Source": bundle.source,
      "X-UruGo-Data-Version": bundle.version,
    },
  });
}
