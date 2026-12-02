// Chunk diminuto: al cargarlo, el runtime de webpack añade <link rel="prefetch">
// para los chunks del mapa (mapbox-gl incluido) sin evaluarlos. Así la descarga
// ocurre en reposo y el coste de CPU llega solo cuando el mapa se monta.
// La función no se llama nunca; solo declara la dependencia con prefetch.
export function prefetchedMapView() {
  return import(/* webpackPrefetch: true */ "@/components/Map");
}
