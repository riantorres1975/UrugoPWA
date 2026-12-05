import { describe, expect, it } from "vitest";
import { getFestiveSeason } from "@/components/FestiveSeason";

describe("getFestiveSeason", () => {
  it("activa del 1 de diciembre al 6 de enero y cambia a Año Nuevo el 26", () => {
    expect(getFestiveSeason(new Date(2026, 10, 30))).toBeNull();
    expect(getFestiveSeason(new Date(2026, 11, 1))).toEqual({ key: "2026", newYear: false, year: 2027 });
    expect(getFestiveSeason(new Date(2026, 11, 26))).toEqual({ key: "2026", newYear: true, year: 2027 });
    expect(getFestiveSeason(new Date(2027, 0, 6))).toEqual({ key: "2026", newYear: true, year: 2027 });
    expect(getFestiveSeason(new Date(2027, 0, 7))).toBeNull();
  });
});
