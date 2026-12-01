import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  isSupabaseConfigured: vi.fn(),
  getConfiguredAdminEmails: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock("@/lib/supabase/config", () => ({
  getConfiguredAdminEmails: mocks.getConfiguredAdminEmails,
  isSupabaseConfigured: mocks.isSupabaseConfigured,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient,
  createSupabaseSessionClient: async () => ({ auth: { getUser: mocks.getUser } }),
}));

import { getAdminAccess } from "@/lib/admin-auth";

describe("getAdminAccess", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isSupabaseConfigured.mockReturnValue(true);
    mocks.getConfiguredAdminEmails.mockReturnValue(new Set(["admin@example.com"]));
    mocks.createSupabaseAdminClient.mockReturnValue(null);
  });

  it("admite al correo configurado cuando está confirmado", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "u1", email: "Admin@Example.com", email_confirmed_at: "2026-01-01T00:00:00Z" } },
      error: null,
    });
    expect(await getAdminAccess()).toEqual({ status: "admin", userId: "u1", email: "admin@example.com" });
  });

  it("niega el acceso si el correo coincide pero no está confirmado", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "u1", email: "admin@example.com", email_confirmed_at: null } },
      error: null,
    });
    expect(await getAdminAccess()).toEqual({ status: "denied", email: "admin@example.com" });
    expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
  });
});
