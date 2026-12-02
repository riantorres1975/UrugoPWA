import { getPublishedRouteData } from "@/lib/route-repository";
import { getJourneyFareSummary } from "@/lib/journey-guidance";
import { routeSignature } from "@/lib/offline-journey-freshness";

// Mismo ciclo que /api/rutas-polyline y cachePublicData(…, 300): las firmas
// solo cambian cuando se publica una ruta, no hace falta calcularlas por petición.
export const revalidate = 300;

export async function GET() {
  const bundle = await getPublishedRouteData();
  return Response.json({
    source: bundle.source,
    routes: await Promise.all(bundle.routes.map(async (route) => ({ id: route.id, signature: await routeSignature(route) }))),
    fares: { bus: getJourneyFareSummary(["Camión urbano"]).totalMxn,
      teleferico: getJourneyFareSummary(["Teleférico Uruapan"]).totalMxn },
  }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" } });
}
