export type MapNetworkInformation = {
  downlink?: number;
  effectiveType?: string;
  saveData?: boolean;
};

type MapLoadContext = {
  connection?: MapNetworkInformation;
  /** `navigator.deviceMemory` (GB, aproximado). Ausente en Safari/Firefox. */
  deviceMemory?: number;
  hasSharedState: boolean;
  isMobile: boolean;
  isOnline: boolean;
};

const MOBILE_AUTO_LOAD_DELAY_MS = 3200;
const DESKTOP_AUTO_LOAD_DELAY_MS = 250;
const CONSTRAINED_EFFECTIVE_TYPES = new Set(["slow-2g", "2g", "3g"]);
// Con poca RAM o red lenta el mapa igual se monta solo, pero más tarde, para que la
// interfaz responda primero. Solo "Ahorro de datos" u offline esperan al toque.
const SLOW_AUTO_LOAD_DELAY_MS = 4500;
const LOW_MEMORY_GB = 4;

export function isMapConnectionConstrained(connection?: MapNetworkInformation) {
  if (!connection) return false;
  if (connection.saveData) return true;
  if (connection.effectiveType && CONSTRAINED_EFFECTIVE_TYPES.has(connection.effectiveType)) {
    return true;
  }
  return typeof connection.downlink === "number" && connection.downlink > 0 && connection.downlink < 1.5;
}

export function shouldPreloadMap({ connection, isOnline }: MapLoadContext) {
  return isOnline && !isMapConnectionConstrained(connection);
}

export function getMapAutoLoadDelay({
  connection,
  deviceMemory,
  hasSharedState,
  isMobile,
  isOnline,
}: MapLoadContext): number | null {
  if (hasSharedState) return 0;
  if (!isOnline || connection?.saveData) return null;
  if (isMapConnectionConstrained(connection)) return SLOW_AUTO_LOAD_DELAY_MS;
  if (typeof deviceMemory === "number" && deviceMemory <= LOW_MEMORY_GB) return SLOW_AUTO_LOAD_DELAY_MS;
  return isMobile ? MOBILE_AUTO_LOAD_DELAY_MS : DESKTOP_AUTO_LOAD_DELAY_MS;
}
