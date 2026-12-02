import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/config", () => ({ getPublicSupabaseConfig: () => null }));

import { buildContentSecurityPolicy } from "@/lib/content-security-policy.mjs";
import { config, proxy } from "@/proxy";

const directive = (csp: string, name: string) => csp.split("; ").find((part) => part.startsWith(`${name} `));

describe("buildContentSecurityPolicy", () => {
  it("la política global mantiene 'unsafe-inline' en script-src", () => {
    expect(directive(buildContentSecurityPolicy(), "script-src")).toContain("'unsafe-inline'");
  });

  it("con nonce elimina 'unsafe-inline' de script-src y conserva el resto de directivas", () => {
    const csp = buildContentSecurityPolicy({ nonce: "abc123" });
    expect(directive(csp, "script-src")).toBe("script-src 'self' 'nonce-abc123'");
    const global = buildContentSecurityPolicy();
    const rest = (value: string) => value.split("; ").filter((part) => !part.startsWith("script-src ")).join("; ");
    expect(rest(csp)).toBe(rest(global));
  });
});

describe("proxy /admin", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("solo actúa sobre /admin", () => {
    expect(config.matcher).toEqual(["/admin/:path*"]);
  });

  it("emite una CSP con nonce distinto por petición y lo reenvía en x-nonce", async () => {
    const first = await proxy(new NextRequest("https://www.urugo.app/admin"));
    const second = await proxy(new NextRequest("https://www.urugo.app/admin/login"));
    const csp1 = first.headers.get("content-security-policy") ?? "";
    const csp2 = second.headers.get("content-security-policy") ?? "";
    const nonce1 = /'nonce-([^']+)'/.exec(csp1)?.[1];
    const nonce2 = /'nonce-([^']+)'/.exec(csp2)?.[1];
    expect(nonce1).toBeTruthy();
    expect(nonce1).not.toBe(nonce2);
    expect(directive(csp1, "script-src")).not.toContain("'unsafe-inline'");
    // Next propaga las cabeceras de la petición reescrita con este prefijo.
    expect(first.headers.get("x-middleware-request-x-nonce")).toBe(nonce1);
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(csp1);
  });
});
