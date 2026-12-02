/**
 * Construcción única de la Content-Security-Policy, compartida por next.config.mjs
 * (política global con 'unsafe-inline' para páginas estáticas/ISR) y proxy.ts
 * (política estricta con nonce solo para /admin, que es dinámico).
 */

const isDev = () => process.env.NODE_ENV === "development";

/**
 * @param {{ nonce?: string }} [options] Con nonce: script-src sin 'unsafe-inline'.
 * @returns {string}
 */
export function buildContentSecurityPolicy({ nonce } = {}) {
  // React Fast Refresh usa eval() en desarrollo; producción no lo necesita.
  // va.vercel-scripts.com: script de debug de Vercel Analytics (solo dev; en producción
  // el script se sirve same-origin vía /_vercel/insights).
  const devSources = isDev() ? " 'unsafe-eval' https://va.vercel-scripts.com" : "";
  const scriptSrc = nonce
    ? `script-src 'self' 'nonce-${nonce}'${devSources}`
    : `script-src 'self' 'unsafe-inline'${devSources}`;

  return [
    "default-src 'self'",
    scriptSrc,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob: https://*.mapbox.com https://*.mapbox.cn https://api.mapbox.com",
    "connect-src 'self' https://*.mapbox.com https://api.mapbox.com",
    "worker-src 'self' blob:",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "manifest-src 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}
