import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), createSupabaseAdminClient: vi.fn(), rateLimit: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: () => "203.0.113.9", rateLimit: mocks.rateLimit }));
vi.mock("@/lib/community-submission", () => ({
  getSafeSourcePath: () => null,
  hashSubmitter: () => "a".repeat(32),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseAdminClient: mocks.createSupabaseAdminClient }));

import { POST } from "@/app/api/community/confirmations/route";
import { getRouteSeoItems } from "@/lib/route-seo";

const request = (body: unknown) => new NextRequest("https://www.urugo.app/api/community/confirmations", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("POST confirmations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue(true);
    mocks.insert.mockResolvedValue({ error: null });
    mocks.createSupabaseAdminClient.mockReturnValue({ from: () => ({ insert: mocks.insert }) });
  });

  it("usa slug y nombre del catálogo, no el nombre enviado por el cliente", async () => {
    const route = getRouteSeoItems()[0];
    const response = await POST(request({ routeKey: route.slug, routeName: "Nombre falso", confirmationType: "seen_today" }));
    expect(response.status).toBe(201);
    expect(mocks.insert.mock.calls[0][0]).toMatchObject({ route_key: route.slug, route_name: route.name });
  });

  it("rechaza claves de ruta con formato válido que no existen en el catálogo", async () => {
    const response = await POST(request({ routeKey: "ruta-inventada-999", routeName: "Ruta", confirmationType: "seen_today" }));
    expect(response.status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
