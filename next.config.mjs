import { randomBytes } from "crypto";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { buildContentSecurityPolicy } from "./lib/content-security-policy.mjs";

// In dev, use a fixed ID so the SW cache isn't busted on every hot reload.
// In production, generate a fresh ID per build to force SW update.
const BUILD_ID = process.env.NODE_ENV === "development"
  ? "dev"
  : randomBytes(4).toString("hex");

/** @type {import('next').NextConfig} */
const baseSecurityHeaders = [
  // Force HTTPS for 2 years, incluyendo subdominios. Permite preload en navegadores.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Prevent MIME-type sniffing
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Disallow embedding in iframes (clickjacking protection)
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Origin-Agent-Cluster", value: "?1" },
  // Limit referrer information sent to third parties
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Restrict access to browser features not used by this app
  {
    key: "Permissions-Policy",
    value: "geolocation=(self), camera=(), microphone=(), payment=()"
  },
  // El filtro XSS heredado está deprecado y puede introducir vulnerabilidades;
  // la guía moderna (OWASP) es desactivarlo y confiar en el CSP.
  { key: "X-XSS-Protection", value: "0" },
];

// CSP global: 'unsafe-inline' en script-src es necesario porque Next inyecta scripts inline
// (self.__next_f.push, payload RSC) con contenido distinto por página; no se pueden cubrir con
// hashes estáticos, y un nonce obliga a render dinámico (rompe SSG/ISR de /ruta/*, blog, etc.).
// /admin queda excluido: es dinámico y proxy.ts le asigna una CSP propia con nonce por petición.
const securityHeaders = [
  ...baseSecurityHeaders,
  { key: "Content-Security-Policy", value: buildContentSecurityPolicy() }
];

const nextConfig = {
  // BotID solo existe en Vercel (VERCEL=1 en el build): el cliente solo debe cargar su desafío allí.
  env: {
    NEXT_PUBLIC_BOTID_ENABLED: process.env.VERCEL === "1" ? "1" : ""
  },
  productionBrowserSourceMaps: false,
  experimental: {
    sri: { algorithm: "sha384" }
  },
  logging: {
    browserToTerminal: process.env.NEXT_E2E === "1" ? false : "warn"
  },

  async redirects() {
    return [
      // El teleférico no es una ruta de camión: su página canónica es la guía
      // dedicada. La URL /ruta/teleferico-uruapan (generada por la plantilla de
      // camión) mostraba info incorrecta, así que se consolida aquí.
      {
        source: "/ruta/teleferico-uruapan",
        destination: "/teleferico-uruapan-horario",
        permanent: true
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "urugo.app" }],
        destination: "https://www.urugo.app/:path*",
        permanent: true
      }
    ];
  },

  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          ...securityHeaders,
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }
        ]
      },
      {
        // Todo excepto /admin (ver comentario en securityHeaders).
        source: "/((?!admin(?:/|$)).*)",
        headers: securityHeaders
      },
      {
        source: "/admin/:path*",
        headers: baseSecurityHeaders
      },
      {
        source: "/apoyar/mi-aporte",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }]
      }
    ];
  },

  webpack(config, { isServer }) {
    if (!isServer) {
      // Read template, stamp with build ID, write sw.js — keeps template pristine
      const root = process.cwd();
      const template = readFileSync(join(root, "public", "sw.template.js"), "utf8");
      const stamped = template.replace(/__BUILD_ID__/g, BUILD_ID);
      writeFileSync(join(root, "public", "sw.js"), stamped, "utf8");
    }
    return config;
  }
};

export default nextConfig;
