import type { Coordinates, RouteData } from "@/lib/types";
import type * as GeoJSON from "geojson";

export const SOURCE_ID = "routes-source";
export const URUAPAN_CENTER: [number, number] = [-102.0584, 19.4208];
export const DEFAULT_ZOOM = 12.3;

const LIGHT_STYLE = "mapbox://styles/mapbox/streets-v12";
const DARK_STYLE = "mapbox://styles/mapbox/dark-v11";

export function getMapStyle(isDark: boolean) {
  return isDark ? DARK_STYLE : LIGHT_STYLE;
}

export function toFeatureCollection(routes: RouteData[]): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  return {
    type: "FeatureCollection",
    features: routes.map((route) => ({
      type: "Feature",
      // Id de nivel superior: lo usa GeoJSONSource.updateData() para reemplazar
      // solo la ruta animada (components/Map.tsx).
      id: route.id,
      properties: {
        id: route.id,
        nombre: route.nombre,
        color: route.color
      },
      geometry: {
        type: "LineString",
        coordinates: route.coordenadas
      }
    }))
  };
}

export function getBoundsFromCoordinates(coordinates: RouteData["coordenadas"]) {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const [lng, lat] of coordinates) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat]
  ] as [[number, number], [number, number]];
}

export function getBoundsFromRoutes(routes: RouteData[]) {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let hasPoint = false;

  for (const route of routes) {
    for (const [lng, lat] of route.coordenadas) {
      hasPoint = true;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }

  if (!hasPoint) {
    return null;
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat]
  ] as [[number, number], [number, number]];
}

export function getInitialMapBounds({
  destination,
  hasSelectedJourney,
  origin,
  routes,
}: {
  destination: Coordinates | null;
  hasSelectedJourney: boolean;
  origin: Coordinates | null;
  routes: RouteData[];
}) {
  if (!hasSelectedJourney && origin && destination) {
    return {
      bounds: getBoundsFromCoordinates([origin, destination]),
      target: "journey" as const,
    };
  }

  const bounds = getBoundsFromRoutes(routes);
  return bounds ? { bounds, target: "routes" as const } : null;
}
