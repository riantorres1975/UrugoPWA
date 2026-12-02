import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ checkBotId: vi.fn(), failing: null as null | (() => never) }));
// Si `failing` está definido se usa una función simple: vitest marca como fallida la prueba cuando un vi.fn lanza.
vi.mock("botid/server", () => ({ checkBotId: (...args: unknown[]) => (mocks.failing ? mocks.failing() : mocks.checkBotId(...args)) }));
vi.mock("@/lib/rate-limit", () => ({
  getClientIp: () => "203.0.113.9",
  rateLimit: vi.fn().mockResolvedValue(false),
}));

import { POST as postAdminMagicLink } from "@/app/api/admin/auth/magic-link/route";
import { POST as postCommunityReport } from "@/app/api/community/reports/route";
import { POST as postSupportContribution } from "@/app/api/support/contributions/route";
import { POST as postSupportManage } from "@/app/api/support/manage/route";
import { BOT_PROTECTED_ROUTES } from "@/lib/bot-protected-routes";
import { rejectBot } from "@/lib/bot-protection";

const routes = [
  ["/api/community/reports", postCommunityReport],
  ["/api/support/contributions", postSupportContribution],
  ["/api/support/manage", postSupportManage],
  ["/api/admin/auth/magic-link", postAdminMagicLink],
] as const;

const request = (path: string) =>
  new NextRequest(`https://www.urugo.app${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });

const human = { isBot: false, isHuman: true, isVerifiedBot: false, bypassed: false };
const bot = { isBot: true, isHuman: false, isVerifiedBot: false, bypassed: false };

describe("BotID en rutas públicas de escritura", () => {
  beforeEach(() => {
    mocks.checkBotId.mockReset();
    mocks.failing = null;
  });

  it.each(routes)("%s responde 403 con JSON en español si es un bot", async (path, post) => {
    mocks.checkBotId.mockResolvedValue(bot);
    const response = await post(request(path));
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: string };
    expect(body.error).toMatch(/persona/);
  });

  it.each(routes)("%s deja pasar a una persona (llega al rate limit)", async (path, post) => {
    mocks.checkBotId.mockResolvedValue(human);
    const response = await post(request(path));
    expect(response.status).toBe(429);
  });

  it("todas las rutas protegidas del servidor están declaradas para el cliente", () => {
    expect(BOT_PROTECTED_ROUTES.map((r) => r.path).sort()).toEqual(routes.map(([path]) => path).sort());
    expect(BOT_PROTECTED_ROUTES.every((r) => r.method === "POST")).toBe(true);
  });
});

describe("rejectBot", () => {
  const originalVercel = process.env.VERCEL;
  beforeEach(() => {
    mocks.checkBotId.mockReset();
    mocks.failing = null;
  });
  afterEach(() => {
    if (originalVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = originalVercel;
  });

  it("fuera de Vercel fuerza el veredicto humano en lugar de llamar a la API de Vercel", async () => {
    delete process.env.VERCEL;
    mocks.checkBotId.mockResolvedValue(human);
    expect(await rejectBot()).toBeNull();
    expect(mocks.checkBotId).toHaveBeenCalledWith({ developmentOptions: { isDevelopment: true, bypass: "HUMAN" } });
  });

  it("en Vercel verifica sin bypass", async () => {
    process.env.VERCEL = "1";
    mocks.checkBotId.mockResolvedValue(human);
    expect(await rejectBot()).toBeNull();
    expect(mocks.checkBotId).toHaveBeenCalledWith(undefined);
  });

  it("propaga las cabeceras recibidas en la respuesta 403", async () => {
    mocks.checkBotId.mockResolvedValue(bot);
    const response = await rejectBot({ "Cache-Control": "private, no-store" });
    expect(response?.status).toBe(403);
    expect(response?.headers.get("cache-control")).toBe("private, no-store");
  });

  it("falla abierto si BotID lanza un error", async () => {
    mocks.failing = () => {
      throw new Error("fallo simulado de BotID");
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await rejectBot();
    expect(result).toBeNull();
  });
});
