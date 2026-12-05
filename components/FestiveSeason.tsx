"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import "@/app/festive.css";

const OFF_KEY = "urugo-festive-off";
const GREETING_KEY = "urugo-festive-greeting";
const LIGHT_COLORS = ["#ff3b4f", "#ffd447", "#3ddc84", "#4fa8ff", "#d4f977", "#ff8a3d"];

/** Temporada: 1 de diciembre al 6 de enero (Día de Reyes), con la hora local del usuario. */
export function getFestiveSeason(now: Date): { key: string; newYear: boolean; year: number } | null {
  const month = now.getMonth();
  const day = now.getDate();
  if (month === 11) return { key: String(now.getFullYear()), newYear: day >= 26, year: now.getFullYear() + 1 };
  if (month === 0 && day <= 6) return { key: String(now.getFullYear() - 1), newYear: true, year: now.getFullYear() };
  return null;
}

const noopSubscribe = () => () => {};

/** Estado del cliente como texto estable ("" en el servidor y fuera de temporada). */
function readClientMode(): string {
  const season = getFestiveSeason(new Date());
  if (!season || localStorage.getItem(OFF_KEY) === season.key) return "";
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const lite = (nav.deviceMemory ?? 8) <= 2 || nav.connection?.saveData === true;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // ponytail: sin saludo bajo automatización (e2e); la decoración sí se renderiza.
  const greet = !navigator.webdriver && localStorage.getItem(GREETING_KEY) !== `${season.key}-${season.newYear}`;
  return [season.key, season.newYear, season.year, lite, still, greet].join("|");
}

/**
 * Decoración de temporada: gorro en el logo (CSS en html.festive), nieve, luces y renos.
 * Todo es aria-hidden y pointer-events:none; se apaga solo fuera de temporada.
 */
export default function FestiveSeason() {
  const pathname = usePathname();
  const snapshot = useSyncExternalStore(noopSubscribe, readClientMode, () => "");
  const [off, setOff] = useState(false);
  const [greetingClosed, setGreetingClosed] = useState(false);
  const active = snapshot !== "" && !off;

  useEffect(() => {
    if (!active) return;
    document.documentElement.classList.add("festive");
    return () => document.documentElement.classList.remove("festive");
  }, [active]);

  if (!active) return null;
  const [key, newYearRaw, yearRaw, liteRaw, stillRaw, greetRaw] = snapshot.split("|");
  const season = { key, newYear: newYearRaw === "true", year: Number(yearRaw) };
  const lite = liteRaw === "true";
  const still = stillRaw === "true";
  const greeting = greetRaw === "true" && !greetingClosed;
  const flakes = lite ? 10 : 22;

  const dismissGreeting = () => {
    localStorage.setItem(GREETING_KEY, `${season.key}-${season.newYear}`);
    setGreetingClosed(true);
  };
  const turnOff = () => {
    localStorage.setItem(OFF_KEY, season.key);
    setOff(true);
  };

  return (
    <>
      <div className="festive-layer" aria-hidden="true">
        <div className="festive-lights">
          {Array.from({ length: 18 }, (_, i) => (
            <span key={i} style={{ "--c": LIGHT_COLORS[i % LIGHT_COLORS.length], "--d": `${(i % 3) * 0.6}s` } as React.CSSProperties} />
          ))}
        </div>
        {!still && Array.from({ length: flakes }, (_, i) => (
          <span
            key={i}
            className="festive-flake"
            style={{
              "--x": `${(i * 37) % 100}vw`,
              "--s": `${0.6 + ((i * 7) % 5) / 6}`,
              "--t": `${9 + ((i * 13) % 9)}s`,
              "--w": `${-((i * 11) % 15)}s`,
            } as React.CSSProperties}
          >
            {i % 3 === 0 ? "❄" : "•"}
          </span>
        ))}
        {!still && !lite && <span className="festive-sleigh">🦌🦌🛷🎅</span>}
      </div>
      {greeting && pathname === "/" && (
        <div className="festive-greeting" role="status">
          <span aria-hidden="true">{season.newYear ? "🎆" : "🎄"}</span>
          <p>{season.newYear ? `¡Feliz ${season.year} de parte de UruGo!` : "¡Felices fiestas de parte de UruGo!"}</p>
          <button type="button" onClick={turnOff}>Quitar adornos</button>
          <button type="button" onClick={dismissGreeting} aria-label="Cerrar saludo">✕</button>
        </div>
      )}
    </>
  );
}
