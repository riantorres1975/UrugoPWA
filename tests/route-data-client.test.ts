import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchRouteDataResponse,
  ROUTE_DATA_SOURCE_HEADER,
} from "@/lib/route-data-client";

function cachedResponse() {
  return new Response(JSON.stringify([{ id: 40, name: "Ruta guardada" }]), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("route-data-client", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("devuelve la respuesta de red cuando llega a tiempo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ id: 41 }]), { status: 200 }),
    ));

    const response = await fetchRouteDataResponse();

    expect(response.headers.get(ROUTE_DATA_SOURCE_HEADER)).toBeNull();
    await expect(response.json()).resolves.toEqual([{ id: 41 }]);
  });

  it("usa Cache Storage cuando la red excede tres segundos", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("caches", {
      open: vi.fn().mockResolvedValue({
        match: vi.fn().mockResolvedValue(cachedResponse()),
      }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
      ),
    );

    const pending = fetchRouteDataResponse();
    await vi.advanceTimersByTimeAsync(3000);
    const response = await pending;

    expect(response.headers.get(ROUTE_DATA_SOURCE_HEADER)).toBe("cache");
    await expect(response.json()).resolves.toEqual([{ id: 40, name: "Ruta guardada" }]);
  });

  it("respeta la cancelacion del componente sin devolver la copia local", async () => {
    vi.stubGlobal("caches", {
      open: vi.fn().mockResolvedValue({
        match: vi.fn().mockResolvedValue(cachedResponse()),
      }),
    });
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    const pending = fetchRouteDataResponse({ signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sin copia local espera más de tres segundos y reintenta una vez", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("caches", {
      open: vi.fn().mockResolvedValue({ match: vi.fn().mockResolvedValue(undefined) }),
    });
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      fetchMock.mock.calls.length === 1
        ? new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
        : Promise.resolve(new Response(JSON.stringify([{ id: 42 }]), { status: 200 }))
    );
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchRouteDataResponse();
    await vi.advanceTimersByTimeAsync(3000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(8000);
    const response = await pending;

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(response.headers.get(ROUTE_DATA_SOURCE_HEADER)).toBeNull();
    await expect(response.json()).resolves.toEqual([{ id: 42 }]);
  });

  it("sin copia local reintenta un error 5xx y devuelve el segundo resultado", async () => {
    vi.stubGlobal("caches", {
      open: vi.fn().mockResolvedValue({ match: vi.fn().mockResolvedValue(undefined) }),
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("down", { status: 503 }))
      .mockResolvedValueOnce(new Response("down", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await fetchRouteDataResponse();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(response.status).toBe(503);
  });
});
