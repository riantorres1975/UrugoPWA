import { initBotId } from "botid/client/core";
import { BOT_PROTECTED_ROUTES } from "@/lib/bot-protected-routes";

// Los scripts del desafío (/<uuid>/.../c.js) solo existen en Vercel, que enruta esas
// peticiones. Fuera de Vercel darían 404 y fetch fallaría en las rutas protegidas.
// next.config.mjs expone NEXT_PUBLIC_BOTID_ENABLED=1 únicamente en builds de Vercel.
if (process.env.NEXT_PUBLIC_BOTID_ENABLED === "1") {
  initBotId({ protect: [...BOT_PROTECTED_ROUTES] });
}
