export const ROUTE_DATA_SOURCE_HEADER = "X-UruGo-Data-Source";

const ROUTE_DATA_URL = "/api/rutas-polyline";
const ROUTE_DATA_CACHE = "rutas-data-v1";
// Con copia local no vale la pena esperar a una red lenta: se muestra la copia.
// Sin copia, la primera visita en 3G necesita margen (el JSON pesa cientos de KB)
// y un reintento antes de mostrar error.
const CACHED_TIMEOUT_MS = 3000;
const UNCACHED_TIMEOUT_MS = 11_000;
const MAX_ATTEMPTS = 2;

function markCachedResponse(response: Response) {
  const headers = new Headers(response.headers);
  headers.set(ROUTE_DATA_SOURCE_HEADER, "cache");
  return new Response(response.clone().body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function readCachedRoutes() {
  if (!("caches" in globalThis)) return null;

  try {
    const cache = await caches.open(ROUTE_DATA_CACHE);
    return await cache.match(ROUTE_DATA_URL, { ignoreVary: true });
  } catch {
    return null;
  }
}

async function fetchWithTimeout(signal: AbortSignal | undefined, timeoutMs: Promise<number>) {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(signal?.reason);
  if (signal?.aborted) {
    abortFromCaller();
  } else {
    signal?.addEventListener("abort", abortFromCaller, { once: true });
  }
  let settled = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  void timeoutMs.then((ms) => {
    if (!settled) timeoutId = setTimeout(() => controller.abort(), ms);
  });

  try {
    // Sin opciones de credentials/mode/cache: coincide con el
    // <link rel="preload" as="fetch" crossorigin="anonymous"> de app/mapa/layout.tsx
    // (mode cors + credentials same-origin), así el navegador reutiliza esa descarga.
    return await fetch(ROUTE_DATA_URL, { signal: controller.signal });
  } finally {
    settled = true;
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

export async function fetchRouteDataResponse(options: { signal?: AbortSignal } = {}) {
  // La consulta a Cache Storage corre en paralelo a la red: solo decide el timeout.
  const cachedLookup = readCachedRoutes();
  const timeoutMs = cachedLookup.then((cached) => (cached ? CACHED_TIMEOUT_MS : UNCACHED_TIMEOUT_MS));

  for (let attempt = 1; ; attempt += 1) {
    const isLastAttempt = attempt >= MAX_ATTEMPTS;
    let response: Response;
    try {
      response = await fetchWithTimeout(options.signal, timeoutMs);
    } catch (error) {
      if (options.signal?.aborted) throw error;
      const cached = await cachedLookup;
      if (cached) return markCachedResponse(cached);
      if (isLastAttempt) throw error;
      continue;
    }

    if (response.ok) return response;
    const cached = await cachedLookup;
    if (cached) return markCachedResponse(cached);
    if (response.status < 500 || isLastAttempt) return response;
  }
}
