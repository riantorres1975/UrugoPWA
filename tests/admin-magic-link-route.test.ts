import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(),
  signInWithOtp: vi.fn(),
  maybeSingle: vi.fn(),
  configured: new Set<string>(),
  pending: [] as Promise<unknown>[],
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<unknown>) => { mocks.pending.push(task()); },
}));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: () => "203.0.113.5", rateLimit: mocks.rateLimit }));
vi.mock("@/lib/supabase/config", () => ({ getConfiguredAdminEmails: () => mocks.configured }));
vi.mock("@/lib/admin-auth-redirect", () => ({ getAdminAuthCallbackUrl: () => "https://www.urugo.app/auth/callback" }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabasePublicServerClient: () => ({ auth: { signInWithOtp: mocks.signInWithOtp } }),
  createSupabaseAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: mocks.maybeSingle }) }) }) }),
  }),
}));

import { POST } from "@/app/api/admin/auth/magic-link/route";

const request = (email: string) => new NextRequest("https://www.urugo.app/api/admin/auth/magic-link", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email }),
});

async function call(email: string) {
  const response = await POST(request(email));
  await Promise.all(mocks.pending.splice(0));
  return response;
}

describe("magic link administrativo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pending.length = 0;
    mocks.configured = new Set(["admin@example.com"]);
    mocks.rateLimit.mockResolvedValue(true);
    mocks.signInWithOtp.mockResolvedValue({ error: null });
    mocks.maybeSingle.mockResolvedValue({ data: null });
  });

  it("responde igual para correos autorizados y no autorizados, pero solo envía a los autorizados", async () => {
    const allowed = await call("admin@example.com");
    const denied = await call("intruso@example.com");
    expect(allowed.status).toBe(200);
    expect(denied.status).toBe(200);
    expect(await allowed.json()).toEqual(await denied.json());
    expect(mocks.signInWithOtp).toHaveBeenCalledTimes(1);
    expect(mocks.signInWithOtp.mock.calls[0][0].email).toBe("admin@example.com");
  });

  it("aplica un límite por correo (3 cada 15 min) en modo fail-closed y responde igual sin enviar", async () => {
    mocks.rateLimit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const response = await call("admin@example.com");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.signInWithOtp).not.toHaveBeenCalled();
    expect(mocks.rateLimit).toHaveBeenCalledWith("admin-magic-link-email:admin@example.com", 3, 900_000, { failClosed: true });
  });

  it("bloquea por IP con 429", async () => {
    mocks.rateLimit.mockResolvedValueOnce(false);
    expect((await call("admin@example.com")).status).toBe(429);
  });
});
