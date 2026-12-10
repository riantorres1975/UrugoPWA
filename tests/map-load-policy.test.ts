import { describe, expect, it } from "vitest";
import {
  getMapAutoLoadDelay,
  isMapConnectionConstrained,
  shouldPreloadMap,
} from "@/lib/map-load-policy";

const fastMobile = {
  connection: { downlink: 10, effectiveType: "4g", saveData: false },
  hasSharedState: false,
  isMobile: true,
  isOnline: true,
};

describe("map-load-policy", () => {
  it("precarga y monta automáticamente el mapa en conexiones rápidas", () => {
    expect(shouldPreloadMap(fastMobile)).toBe(true);
    expect(getMapAutoLoadDelay(fastMobile)).toBe(3200);
    expect(getMapAutoLoadDelay({ ...fastMobile, isMobile: false })).toBe(250);
  });

  it.each([
    { saveData: true },
    { effectiveType: "2g" },
    { effectiveType: "3g" },
    { downlink: 0.8 },
  ])("considera restringida la conexión $effectiveType", (connection) => {
    expect(isMapConnectionConstrained(connection)).toBe(true);
    expect(shouldPreloadMap({ ...fastMobile, connection })).toBe(false);
    expect(getMapAutoLoadDelay({ ...fastMobile, connection })).toBe(connection.saveData ? null : 4500);
  });

  it("monta el mapa más tarde en equipos con 4 GB de RAM o menos", () => {
    expect(getMapAutoLoadDelay({ ...fastMobile, deviceMemory: 4 })).toBe(4500);
    expect(getMapAutoLoadDelay({ ...fastMobile, deviceMemory: 2 })).toBe(4500);
    expect(shouldPreloadMap({ ...fastMobile, deviceMemory: 2 })).toBe(true);
    expect(getMapAutoLoadDelay({ ...fastMobile, deviceMemory: 8 })).toBe(3200);
    expect(getMapAutoLoadDelay({ ...fastMobile, deviceMemory: 2, hasSharedState: true })).toBe(0);
  });

  it("espera interacción cuando el dispositivo está offline", () => {
    const offline = { ...fastMobile, isOnline: false };

    expect(shouldPreloadMap(offline)).toBe(false);
    expect(getMapAutoLoadDelay(offline)).toBeNull();
  });

  it("prioriza inmediatamente una ruta compartida", () => {
    expect(getMapAutoLoadDelay({
      ...fastMobile,
      connection: { saveData: true },
      hasSharedState: true,
      isOnline: false,
    })).toBe(0);
  });
});
