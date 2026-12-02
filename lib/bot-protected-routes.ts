/**
 * Rutas que el cliente debe marcar para que BotID adjunte su desafío (instrumentation-client.ts).
 * Una ruta que llame a rejectBot() y no esté aquí recibiría isBot=true para todos, personas incluidas.
 * Vive aparte de bot-protection.ts para no meter botid/server en el bundle del cliente.
 */
export const BOT_PROTECTED_ROUTES = [
  { path: "/api/community/reports", method: "POST" },
  { path: "/api/support/contributions", method: "POST" },
  { path: "/api/support/manage", method: "POST" },
  { path: "/api/admin/auth/magic-link", method: "POST" },
] as const;
