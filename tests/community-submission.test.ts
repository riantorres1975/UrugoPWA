import { afterEach, describe, expect, it, vi } from "vitest";
import { hashSubmitter } from "@/lib/community-submission";

describe("hashSubmitter", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("usa REPORTER_HASH_SECRET y es determinista", () => {
    vi.stubEnv("REPORTER_HASH_SECRET", "secreto-dedicado-largo");
    const hash = hashSubmitter("203.0.113.1");
    expect(hash).toMatch(/^[0-9a-f]{32}$/);
    expect(hashSubmitter("203.0.113.1")).toBe(hash);
  });

  it("falla en producción si falta el secreto dedicado, aunque exista la service key", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REPORTER_HASH_SECRET", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    expect(() => hashSubmitter("203.0.113.1")).toThrow(/REPORTER_HASH_SECRET/);
  });

  it("no hashea IPs desconocidas", () => {
    expect(hashSubmitter("unknown")).toBeNull();
  });
});
