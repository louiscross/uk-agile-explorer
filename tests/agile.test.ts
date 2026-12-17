import { describe, expect, it } from "vitest";
import {
  findCheapestWindow,
  formatSlotsCsv,
  londonHour,
  parseOctopusRates,
  summarizeSlots,
  type TariffSlot,
} from "@/lib/agile";

function buildSlots(prices: readonly number[], startIso = "2026-12-17T00:00:00.000Z"): TariffSlot[] {
  const startMs = Date.parse(startIso);
  const stepMs = 30 * 60 * 1000;
  return prices.map((pricePence, index) => ({
    validFrom: new Date(startMs + index * stepMs).toISOString(),
    validTo: new Date(startMs + (index + 1) * stepMs).toISOString(),
    pricePence,
  }));
}

describe("parseOctopusRates", () => {
  it("prefers DIRECT_DEBIT rows when multiple payment methods appear and sorts chronologically", () => {
    const payload = {
      results: [
        {
          value_inc_vat: 22.4,
          valid_from: "2026-12-17T00:30:00Z",
          valid_to: "2026-12-17T01:00:00Z",
          payment_method: "DIRECT_DEBIT",
        },
        {
          value_inc_vat: 24.9,
          valid_from: "2026-12-17T00:30:00Z",
          valid_to: "2026-12-17T01:00:00Z",
          payment_method: "NON_DIRECT_DEBIT",
        },
        {
          value_inc_vat: -1.25,
          valid_from: "2026-12-17T00:00:00Z",
          valid_to: "2026-12-17T00:30:00Z",
          payment_method: "DIRECT_DEBIT",
        },
        {
          value_inc_vat: "bad",
          valid_from: "2026-12-17T01:00:00Z",
          valid_to: "2026-12-17T01:30:00Z",
        },
      ],
    };

    const parsed = parseOctopusRates(payload);
    expect(parsed).toEqual([
      {
        validFrom: "2026-12-17T00:00:00.000Z",
        validTo: "2026-12-17T00:30:00.000Z",
        pricePence: -1.25,
      },
      {
        validFrom: "2026-12-17T00:30:00.000Z",
        validTo: "2026-12-17T01:00:00.000Z",
        pricePence: 22.4,
      },
    ]);
  });

  it("handles malformed payloads gracefully", () => {
    expect(parseOctopusRates(null)).toEqual([]);
    expect(parseOctopusRates({ results: "invalid" })).toEqual([]);
  });
});

describe("findCheapestWindow", () => {
  it("finds the lowest contiguous window including negative prices", () => {
    const slots = buildSlots([18, 16, 12, -2, -4, 5, 25, 30]);
    const window = findCheapestWindow(slots, 1.5);
    expect(window).not.toBeNull();
    expect(window?.slotCount).toBe(3);
    expect(window?.start).toBe(slots[3]?.validFrom);
    expect(window?.end).toBe(slots[5]?.validTo);
    expect(window?.averagePence).toBe(-0.33);
  });

  it("never bridges non-contiguous time gaps", () => {
    const first = buildSlots([5], "2026-12-17T00:00:00.000Z");
    const afterGap = buildSlots([4], "2026-12-17T02:00:00.000Z");
    expect(findCheapestWindow([...first, ...afterGap], 1)).toBeNull();
  });

  it("returns null when slots are fewer than the requested window", () => {
    const slots = buildSlots([10, 12]);
    expect(findCheapestWindow(slots, 2)).toBeNull();
  });
});

describe("summarizeSlots and London local hours", () => {
  it("respects BST vs GMT when classifying night, midday, and peak slots", () => {
    // 15:00 UTC in summer (July) is 16:00 BST -> peak bucket!
    expect(londonHour("2026-07-01T15:00:00.000Z")).toBe(16);
    // 15:00 UTC in winter (December) is 15:00 GMT -> midday bucket!
    expect(londonHour("2026-12-17T15:00:00.000Z")).toBe(15);

    const winterDay = buildSlots(
      Array.from({ length: 48 }, (_, index) => {
        const hour = Math.floor(index / 2);
        if (hour < 6) return 18;
        if (hour >= 10 && hour < 16) return -1;
        if (hour >= 16 && hour < 19) return 38;
        return 22;
      }),
      "2026-12-17T00:00:00.000Z"
    );

    const summary = summarizeSlots(winterDay, "2026-12-17T16:15:00.000Z");
    expect(summary.currentPence).toBe(38);
    expect(summary.nightMeanPence).toBe(18);
    expect(summary.middayMeanPence).toBe(-1);
    expect(summary.peakMeanPence).toBe(38);
    expect(summary.negativeSlotCount).toBe(12);
    expect(summary.minSlot?.pricePence).toBe(-1);
    expect(summary.maxSlot?.pricePence).toBe(38);
  });
});

describe("formatSlotsCsv", () => {
  it("joins import and export rates by slot start time", () => {
    const imports = buildSlots([-2.1, 14.5]);
    const exports = buildSlots([8.4]);
    const csv = formatSlotsCsv(imports, exports);
    expect(csv).toBe(
      [
        "valid_from_utc,valid_to_utc,import_p_kwh,export_p_kwh",
        "2026-12-17T00:00:00.000Z,2026-12-17T00:30:00.000Z,-2.10,8.40",
        "2026-12-17T00:30:00.000Z,2026-12-17T01:00:00.000Z,14.50,",
        "",
      ].join("\n")
    );
  });
});
