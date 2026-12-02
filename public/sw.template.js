const STATIC_CACHE_NAME = "rutas-static-__BUILD_ID__";
// Route data is compatible across app builds. Keep it until the schema changes
// so activating a new worker does not leave an offline user without routes.
const DATA_CACHE_NAME = "rutas-data-v1";
// /_next/static/* lleva hash en el nombre: es inmutable y sirve entre deploys.
// Vive en su propia caché para no volver a bajarlo en cada versión; se poda
// por antigüedad para que no crezca sin límite.
const ASSETS_CACHE_NAME = "rutas-assets-v1";
const ASSETS_CACHE_MAX_ENTRIES = 150;
const CACHE_PREFIXES = ["rutas-static-", "rutas-data-", "rutas-assets-"];
const DATA_NETWORK_WAIT_MS = 1500;
// Igual que el timeout sin copia de lib/route-data-client.ts.
const DATA_NETWORK_TIMEOUT_MS = 11000;
const NAVIGATION_NETWORK_WAIT_MS = 3000;
const DATA_SOURCE_HEADER = "X-UruGo-Data-Source";
// Páginas cuyos chunks de JS/CSS se guardan al instalar para abrir sin red.
const CHUNK_SOURCE_PAGES = ["/", "/mapa"];
const NEXT_STATIC_URL_PATTERN = /\/_next\/static\/[^"'\s\\)<>]+/g;

// Rutas privadas o con sesión: el SW no las toca (ni red ni Cache Storage).
// /api/rutas-polyline es la única API pública que se gestiona aquí.
function isPrivatePath(pathname) {
  return (
    /^\/(?:admin|auth)(?:\/|$)/.test(pathname) ||
    /^\/apoyar\/mi-aporte(?:\/|$)/.test(pathname) ||
    (pathname.startsWith("/api/") && pathname !== "/api/rutas-polyline")
  );
}

// Only shell assets are pre-cached during install.
// /api/rutas-polyline is NOT included here: if the server is cold on first install,
// addAll() would throw and block the entire SW installation.
// The data endpoint is handled lazily via network-first on first fetch.
const APP_SHELL_ASSETS = [
  "/",
  "/mapa",
  "/privacidad",
  "/manifest.json",
  "/offline.html",
  "/theme.js",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE_NAME);
      // Pre-cache shell assets individually so a single failure does not
      // block the whole installation. Errors are logged but not fatal.
      await Promise.allSettled(
        APP_SHELL_ASSETS.map(async (url) => {
          try {
            await staticCache.add(url);
          } catch (err) {
            console.warn("[sw] Failed to pre-cache:", url, err);
          }
        })
      );
      await precachePageChunks(staticCache).catch((err) => {
        console.warn("[sw] Failed to pre-cache page chunks:", err);
      });
      // Do NOT call skipWaiting() here — let the app notify the user
      // of a pending update via the SKIP_WAITING message instead.
    })()
  );
});

// Sin esto, /mapa precacheada abre sin red pero sus chunks no están: la página
// queda en blanco. Se leen del HTML ya guardado, así no se descarga dos veces.
async function precachePageChunks(staticCache) {
  const urls = new Set();
  for (const page of CHUNK_SOURCE_PAGES) {
    const response = await staticCache.match(page);
    if (!response) continue;
    const html = await response.text();
    for (const match of html.match(NEXT_STATIC_URL_PATTERN) || []) urls.add(match);
  }
  if (urls.size === 0) return;

  const assetsCache = await caches.open(ASSETS_CACHE_NAME);
  await Promise.allSettled(
    [...urls].map(async (url) => {
      if (await assetsCache.match(url)) return;
      await assetsCache.add(url);
    })
  );
  await trimCache(assetsCache, ASSETS_CACHE_MAX_ENTRIES);
}

// cache.keys() conserva el orden de inserción: se borran las más antiguas.
async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  const excess = keys.length - maxEntries;
  if (excess <= 0) return;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              CACHE_PREFIXES.some((prefix) => key.startsWith(prefix)) &&
              ![STATIC_CACHE_NAME, DATA_CACHE_NAME, ASSETS_CACHE_NAME].includes(key)
          )
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function cacheFirst(request, event, cacheName = STATIC_CACHE_NAME, maxEntries = 0) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (response.ok) {
    const stored = cache.put(request, response.clone()).catch((error) => {
      console.warn("[sw] Failed to update cache:", request.url || request, error);
    });
    event.waitUntil(
      maxEntries > 0
        ? stored.then(() => trimCache(cache, maxEntries)).catch(() => undefined)
        : stored
    );
  }
  return response;
}

function markCachedData(response) {
  const headers = new Headers(response.headers);
  headers.set(DATA_SOURCE_HEADER, "cache");
  return new Response(response.clone().body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function fetchFreshData(request, cache) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DATA_NETWORK_TIMEOUT_MS);

  // no-cache: el navegador revalida con ETag (304 si nada cambió) en vez de
  // volver a bajar el JSON completo como hacía no-store.
  return fetch(request, { cache: "no-cache", signal: controller.signal })
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone()).catch((error) => {
          console.warn("[sw] Failed to update route data:", request.url || request, error);
        });
      }
      return response;
    })
    .finally(() => clearTimeout(timeoutId));
}

async function networkFirstData(request, cacheName) {
  const cache = await caches.open(cacheName);
  // Next adds App Router headers to `Vary` even though this JSON endpoint has
  // one representation. Ignore them so reloads can reuse the same route data.
  const cached = await cache.match(request, { ignoreVary: true });
  const networkOutcome = fetchFreshData(request, cache).then(
    (response) => ({ type: "response", response }),
    () => ({ type: "error" })
  );

  if (!cached) {
    const outcome = await networkOutcome;
    return {
      response: outcome.type === "response"
        ? outcome.response
        : new Response("Offline", { status: 503 }),
      completion: Promise.resolve()
    };
  }

  let waitTimer;
  const fastOutcome = await Promise.race([
    networkOutcome,
    new Promise((resolve) => {
      waitTimer = setTimeout(() => resolve({ type: "timeout" }), DATA_NETWORK_WAIT_MS);
    })
  ]);
  clearTimeout(waitTimer);

  if (fastOutcome.type === "response" && fastOutcome.response.ok) {
    return { response: fastOutcome.response, completion: Promise.resolve() };
  }

  return {
    response: markCachedData(cached),
    completion: fastOutcome.type === "timeout"
      ? networkOutcome.then(() => undefined)
      : Promise.resolve()
  };
}

function canonicalNavigationUrl(request) {
  const url = new URL(request.url);
  return `${url.origin}${url.pathname}`;
}

async function navigationFallback(request, cache) {
  const cacheKey = canonicalNavigationUrl(request);
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const offline = await cache.match("/offline.html");
  return (
    offline ||
    new Response("Offline", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    })
  );
}

// Network-first con límite: en 3G inestable una navegación puede colgarse
// decenas de segundos. Si hay copia y la red tarda más de 3 s, se sirve la
// copia y la respuesta de red, cuando llegue, actualiza la caché.
function networkFirstNavigation(request, event) {
  const cacheKey = canonicalNavigationUrl(request);
  const network = fetch(request).then((response) => ({
    response,
    copy: response.ok ? response.clone() : null
  }));
  event.waitUntil(
    network
      .then(async ({ copy }) => {
        if (!copy) return;
        const cache = await caches.open(STATIC_CACHE_NAME);
        await cache.put(cacheKey, copy);
      })
      .catch(() => undefined)
  );

  return (async () => {
    const cache = await caches.open(STATIC_CACHE_NAME);
    const cached = await cache.match(cacheKey);
    const fromNetwork = network.then(
      ({ response }) => (response.status >= 500 && cached ? cached : response),
      () => navigationFallback(request, cache)
    );
    if (!cached) return fromNetwork;

    let waitTimer;
    const slowNetwork = new Promise((resolve) => {
      waitTimer = setTimeout(() => resolve(cached), NAVIGATION_NETWORK_WAIT_MS);
    });
    try {
      return await Promise.race([fromNetwork, slowNetwork]);
    } finally {
      clearTimeout(waitTimer);
    }
  })();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  if (isPrivatePath(requestUrl.pathname)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request, event));
    return;
  }

  if (requestUrl.pathname === "/api/rutas-polyline") {
    const strategy = networkFirstData(request, DATA_CACHE_NAME);
    event.respondWith(strategy.then((result) => result.response));
    event.waitUntil(strategy.then((result) => result.completion));
    return;
  }

  if (requestUrl.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, event, ASSETS_CACHE_NAME, ASSETS_CACHE_MAX_ENTRIES));
    return;
  }

  const isStaticAsset =
    requestUrl.pathname.startsWith("/icons/") ||
    requestUrl.pathname === "/manifest.json" ||
    /\.(?:js|css|json|png|jpg|jpeg|svg|ico|woff2?)$/i.test(requestUrl.pathname);

  if (isStaticAsset) {
    event.respondWith(cacheFirst(request, event));
  }
});
