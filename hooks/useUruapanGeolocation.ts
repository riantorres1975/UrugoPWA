"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  haversineMeters,
  isAccurateEnoughForAutomaticOrigin,
  isWithinUruapanServiceArea,
} from "@/lib/geo";
import type { Coordinates } from "@/lib/types";

export type GeoStatus = "idle" | "locating" | "ok" | "outside" | "inaccurate" | "error";
export type UserLocationFix = {
  location: Coordinates;
  accuracyM: number;
};

// Por debajo de esto el GPS solo "tiembla": no vale un render de toda la página.
const MIN_MOVEMENT_M = 10;
const MIN_ACCURACY_CHANGE_M = 10;

/**
 * `continuous` (modo viaje) mantiene un watchPosition de alta precisión. Fuera
 * de él basta el primer fix bueno: se deja de vigilar para no gastar batería
 * ni re-renderizar con cada lectura del GPS.
 */
export function useUruapanGeolocation(disabled = false, continuous = false) {
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [liveLocation, setLiveLocation] = useState<Coordinates | null>(null);
  const [status, setStatus] = useState<GeoStatus>(disabled ? "idle" : "locating");
  const [accuracyWarning, setAccuracyWarning] = useState(false);
  const [locationAccuracyM, setLocationAccuracyM] = useState<number | null>(null);
  const liveLocationRef = useRef<Coordinates | null>(null);
  const lastFixRef = useRef<UserLocationFix | null>(null);
  const hasOriginFixRef = useRef(false);
  const liveLocationListenersRef = useRef(new Set<(location: Coordinates) => void>());

  const publishLiveLocation = useCallback((location: Coordinates) => {
    liveLocationRef.current = location;
    setLiveLocation(location);
    for (const listener of liveLocationListenersRef.current) listener(location);
  }, []);

  const subscribeToLiveLocation = useCallback((listener: (location: Coordinates) => void) => {
    liveLocationListenersRef.current.add(listener);
    if (liveLocationRef.current) listener(liveLocationRef.current);
    return () => {
      liveLocationListenersRef.current.delete(listener);
    };
  }, []);

  const markOutside = useCallback(() => {
    lastFixRef.current = null;
    setUserLocation(null);
    setLiveLocation(null);
    liveLocationRef.current = null;
    setAccuracyWarning(false);
    setLocationAccuracyM(null);
    setStatus("outside");
  }, []);

  const clearAccuracyWarning = useCallback(() => setAccuracyWarning(false), []);

  const applyPosition = useCallback((position: GeolocationPosition, updateOrigin: boolean) => {
    const coords: Coordinates = [position.coords.longitude, position.coords.latitude];
    const accuracyM = position.coords.accuracy;

    if (!isAccurateEnoughForAutomaticOrigin(accuracyM)) {
      lastFixRef.current = null;
      setAccuracyWarning(true);
      setLocationAccuracyM(accuracyM);
      setStatus("inaccurate");
      return null;
    }

    if (!isWithinUruapanServiceArea(coords)) {
      if (!updateOrigin && liveLocationRef.current) {
        lastFixRef.current = null;
        setAccuracyWarning(false);
        setStatus("outside");
        return null;
      }
      markOutside();
      return null;
    }

    const fix = { location: coords, accuracyM } satisfies UserLocationFix;
    const last = lastFixRef.current;
    if (
      !updateOrigin
      && last
      // Un movimiento menor que la precisión reportada es ruido; con buena señal
      // (precisión < 10 m) se respeta para no retrasar avisos como "Llegaste".
      && haversineMeters(last.location, coords) < Math.min(MIN_MOVEMENT_M, accuracyM)
      && Math.abs(last.accuracyM - accuracyM) < MIN_ACCURACY_CHANGE_M
    ) {
      return fix;
    }

    lastFixRef.current = fix;
    publishLiveLocation(coords);
    setAccuracyWarning(false);
    setLocationAccuracyM(accuracyM);
    setStatus("ok");
    if (updateOrigin) setUserLocation(coords);
    return fix;
  }, [markOutside, publishLiveLocation]);

  const requestLocation = useCallback((fresh = false) => {
    if (!navigator.geolocation) {
      setStatus("error");
      return Promise.resolve<UserLocationFix | null>(null);
    }

    setStatus("locating");
    return new Promise<UserLocationFix | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => resolve(applyPosition(position, true)),
        () => {
          setStatus("error");
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: fresh ? 0 : 15_000 },
      );
    });
  }, [applyPosition]);

  // Cada vez que se vuelve a usar el GPS como origen, el primer fix lo fija.
  // Entrar o salir del modo viaje no debe mover el origen ya calculado.
  useEffect(() => {
    hasOriginFixRef.current = false;
  }, [disabled]);

  useEffect(() => {
    if (disabled) return;
    if (!navigator.geolocation) {
      const timer = window.setTimeout(() => setStatus("error"), 0);
      return () => window.clearTimeout(timer);
    }

    let watchId: number | null = null;
    const stopWatching = () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
    };

    // Fuera del modo viaje se vigila solo hasta el primer fix aceptado: el GPS
    // suele mejorar en los primeros segundos y getCurrentPosition se quedaría
    // con una lectura imprecisa.
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        const fix = applyPosition(position, !hasOriginFixRef.current);
        if (!fix) return;
        hasOriginFixRef.current = true;
        if (!continuous) stopWatching();
      },
      () => setStatus("error"),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 }
    );

    return stopWatching;
  }, [applyPosition, continuous, disabled]);

  return {
    userLocation,
    liveLocation,
    status,
    accuracyWarning,
    locationAccuracyM,
    markOutside,
    clearAccuracyWarning,
    requestLocation,
    subscribeToLiveLocation,
  };
}
