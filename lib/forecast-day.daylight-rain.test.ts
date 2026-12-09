import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { daylightRainPhrase, filterDaylightHours, peakProbBand } from "@/lib/forecast-day";
import { dayKeyPe } from "@/lib/format";
import type { ForecastHour } from "@/lib/types";

/** `hourPe` en America/Lima → ISO UTC. */
function hourIso(dayPe: string, hourPe: number): string {
  const [y, m, d] = dayPe.split("-").map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hourPe + 5, 0, 0);
  return new Date(utcMs).toISOString();
}

function stubHour(dayPe: string, hourPe: number, precip_prob: number): ForecastHour {
  return {
    district_id: "huaraz",
    valid_utc: hourIso(dayPe, hourPe),
    t_c: 12,
    rh: 70,
    precip_prob,
    precip_mm: 0,
    u: 0,
    v: 0,
    td_c: 8,
    t_ref27_c: null,
    cloud_cover: 40,
  };
}

describe("daylightRainPhrase", () => {
  it("una sola hora pico → a las 7 a. m.", () => {
    const day = "2026-12-08";
    const hours = [
      stubHour(day, 6, 20),
      stubHour(day, 7, 80),
      stubHour(day, 8, 30),
      stubHour(day, 12, 10),
    ];
    const text = daylightRainPhrase(hours, day);
    assert.match(text, /a las 7\u00a0a\.\s*m\./);
    assert.doesNotMatch(text, /entre/);
  });

  it("varias horas seguidas con el máximo → entre inicio y fin", () => {
    const day = "2026-12-08";
    const hours = [
      stubHour(day, 6, 20),
      stubHour(day, 7, 70),
      stubHour(day, 8, 70),
      stubHour(day, 9, 70),
      stubHour(day, 10, 40),
    ];
    const text = daylightRainPhrase(hours, day);
    assert.match(text, /entre 7\u00a0a\.\s*m\. y 9\u00a0a\.\s*m\./);
  });

  it("franja que cruza medianoche no inventa entre 7 a. m. y 7 a. m.", () => {
    const eve = "2026-12-08";
    const morn = "2026-12-09";
    // Lluvia fuerte de noche (cruza medianoche) + pico diurno distinto
    const hours = [
      stubHour(eve, 19, 90),
      stubHour(eve, 20, 90),
      stubHour(eve, 21, 90),
      stubHour(eve, 22, 90),
      stubHour(eve, 23, 90),
      stubHour(morn, 0, 90),
      stubHour(morn, 1, 90),
      stubHour(morn, 2, 90),
      stubHour(morn, 3, 90),
      stubHour(morn, 4, 90),
      stubHour(morn, 5, 90),
      stubHour(morn, 6, 40),
      stubHour(morn, 7, 55),
      stubHour(morn, 8, 35),
      stubHour(morn, 12, 20),
    ];
    const dayKey = dayKeyPe(hourIso(morn, 12));
    assert.equal(dayKey, morn);

    const daylight = filterDaylightHours(hours, dayKey);
    assert.ok(daylight.every((h) => {
      const hr = Number(
        new Intl.DateTimeFormat("en-US", {
          timeZone: "America/Lima",
          hour: "numeric",
          hourCycle: "h23",
        }).formatToParts(new Date(h.valid_utc)).find((p) => p.type === "hour")?.value,
      );
      return hr >= 6 && hr < 18;
    }));
    assert.ok(!daylight.some((h) => h.valid_utc.includes("T00:") || h.valid_utc.includes("T01:")));

    const band = peakProbBand(daylight);
    assert.ok(band);
    assert.equal(band!.start, band!.end);

    const text = daylightRainPhrase(hours, dayKey);
    assert.doesNotMatch(text, /entre 7\u00a0a\.\s*m\. y 7\u00a0a\.\s*m\./);
    assert.doesNotMatch(text, /entre 7 a\. m\. y 7 a\. m\./);
    assert.match(text, /a las 7\u00a0a\.\s*m\./);
  });
});
