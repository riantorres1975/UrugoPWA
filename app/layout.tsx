import type { Metadata, Viewport } from "next";
import { DM_Sans, Playfair_Display } from "next/font/google";
import FestiveSeason from "@/components/FestiveSeason";
import PWARegistrar from "@/components/PWARegistrar";
import PWAInstallBanner from "@/components/PWAInstallBanner";
import AdaptiveTheme from "@/components/AdaptiveTheme";
import PrivacySafeAnalytics from "@/components/PrivacySafeAnalytics";
import ClientErrorReporter from "@/components/ClientErrorReporter";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";
import "./brand.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
  weight: ["400", "500", "600"],
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
  weight: ["700", "900"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "UruGo | Rutas de camiones y Teleférico en Uruapan",
    template: "%s | UruGo"
  },
  description: "Consulta rutas de camiones Uruapan, horario y tarifa del Teleférico 2026. Mapa interactivo multimodal, sin registro ni instalación.",
  applicationName: "UruGo",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" }
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "UruGo",
    // Pantallas de inicio iOS (portrait): fondo del manifest + logo, generadas por tamaño de iPhone.
    startupImage: [
      [1170, 2532, 390, 844, 3],
      [1179, 2556, 393, 852, 3],
      [1290, 2796, 430, 932, 3],
      [1284, 2778, 428, 926, 3],
      [1125, 2436, 375, 812, 3],
      [828, 1792, 414, 896, 2],
      [750, 1334, 375, 667, 2],
      [1242, 2688, 414, 896, 3],
      [1080, 2340, 360, 780, 3],
      [1206, 2622, 402, 874, 3],
      [1320, 2868, 440, 956, 3]
    ].map(([w, h, dw, dh, dpr]) => ({
      url: `/splash/splash-${w}x${h}.png`,
      media: `(device-width: ${dw}px) and (device-height: ${dh}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`
    }))
  },
  openGraph: {
    title: "UruGo — Rutas de camiones y Teleférico en Uruapan",
    description: "Encuentra tu ruta en Uruapan. Camiones urbanos y Teleférico en un solo mapa interactivo.",
    url: SITE_URL,
    siteName: "UruGo",
    images: [
      {
        url: `${SITE_URL}/api/og`,
        width: 1200,
        height: 630,
        alt: "UruGo — Mapa de rutas de transporte en Uruapan"
      }
    ],
    locale: "es_MX",
    type: "website"
  },
  twitter: {
    card: "summary_large_image",
    title: "UruGo — Rutas Uruapan",
    description: "Camiones urbanos y Teleférico en Uruapan en un mapa interactivo.",
    images: ["https://www.urugo.app/api/og"]
  }
};

export const viewport: Viewport = {
  themeColor: "#0c110a",
  // Necesario para que env(safe-area-inset-*) funcione en iPhone con notch/barra inferior.
  viewportFit: "cover",
  // Con teclado abierto, Android Chrome encoge el viewport en vez de panear:
  // los paneles anclados abajo (chat, sheets) quedan visibles sobre el teclado.
  interactiveWidget: "resizes-content"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-MX" suppressHydrationWarning>
      <body
        className={`${dmSans.variable} ${playfair.variable} min-h-dvh bg-[var(--background)] font-sans text-[var(--foreground)] antialiased`}
      >
        {/* External script (CSP sin unsafe-inline); se ejecuta antes del primer paint para evitar el flash de tema */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- debe ser síncrono para fijar el tema antes del primer paint */}
        <script src="/theme.js" />
        <AdaptiveTheme />
        <PWARegistrar />
        <PWAInstallBanner />
        <ClientErrorReporter />
        {children}
        <FestiveSeason />
        <PrivacySafeAnalytics />
      </body>
    </html>
  );
}
