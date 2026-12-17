export interface TariffSlot {
  readonly validFrom: string;
  readonly validTo: string;
  readonly pricePence: number;
}

export interface WeatherSlot {
  readonly hourUtc: string;
  readonly shortwaveWm2: number | null;
  readonly cloudCoverPct: number | null;
  readonly tempC: number | null;
}

export interface CheapestWindow {
  readonly start: string;
  readonly end: string;
  readonly durationHours: number;
  readonly slotCount: number;
  readonly averagePence: number;
  readonly savingVsDayMeanPence: number | null;
  readonly savingVsPeakPence: number | null;
}

export interface DaySummary {
  readonly currentPence: number | null;
  readonly minSlot: TariffSlot | null;
  readonly maxSlot: TariffSlot | null;
  readonly dayMeanPence: number | null;
  readonly middayMeanPence: number | null;
  readonly nightMeanPence: number | null;
  readonly peakMeanPence: number | null;
  readonly negativeSlotCount: number;
}

const HALF_HOUR_MS = 30 * 60 * 1000;
const CONTIGUOUS_TOLERANCE_MS = 1000;
const FOREVER_ISO = "9999-12-31T00:00:00.000Z";

const LONDON_HOUR_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  hour: "2-digit",
  hour12: false,
});

export function londonHour(isoUtc: string): number {
  const parsed = Date.parse(isoUtc);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid ISO timestamp: ${isoUtc}`);
  }
  const hourStr = LONDON_HOUR_FMT.format(new Date(parsed));
  return Number.parseInt(hourStr, 10) % 24;
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function meanOf(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const total = values.reduce((acc, item) => acc + item, 0);
  return roundTwo(total / values.length);
}

interface RawRateRow {
  readonly value_inc_vat?: unknown;
  readonly valid_from?: unknown;
  readonly valid_to?: unknown;
  readonly payment_method?: unknown;
}

export function parseOctopusRates(payload: unknown): readonly TariffSlot[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }
  const rawResults = (payload as { results?: unknown }).results;
  if (!Array.isArray(rawResults)) {
    return [];
  }

  const rows = rawResults.filter(
    (item): item is RawRateRow => Boolean(item) && typeof item === "object"
  );
  const hasDirectDebit = rows.some((row) => row.payment_method === "DIRECT_DEBIT");
  const eligible = hasDirectDebit
    ? rows.filter((row) => row.payment_method == null || row.payment_method === "DIRECT_DEBIT")
    : rows;

  const parsed: TariffSlot[] = [];
  for (const row of eligible) {
    if (typeof row.value_inc_vat !== "number" || !Number.isFinite(row.value_inc_vat)) {
      continue;
    }
    if (typeof row.valid_from !== "string") {
      continue;
    }
    const fromMs = Date.parse(row.valid_from);
    if (Number.isNaN(fromMs)) {
      continue;
    }
    const toIso = typeof row.valid_to === "string" ? row.valid_to : FOREVER_ISO;
    const toMs = Date.parse(toIso);
    if (Number.isNaN(toMs) || toMs <= fromMs) {
      continue;
    }
    parsed.push({
      validFrom: new Date(fromMs).toISOString(),
      validTo: new Date(toMs).toISOString(),
      pricePence: roundTwo(row.value_inc_vat),
    });
  }

  return parsed.toSorted((a, b) => Date.parse(a.validFrom) - Date.parse(b.validFrom));
}

function isContiguousSlice(slots: readonly TariffSlot[], startIndex: number, count: number): boolean {
  for (let offset = 0; offset < count; offset++) {
    const current = slots[startIndex + offset];
    if (!current) {
      return false;
    }
    const duration = Date.parse(current.validTo) - Date.parse(current.validFrom);
    if (Math.abs(duration - HALF_HOUR_MS) > CONTIGUOUS_TOLERANCE_MS) {
      return false;
    }
    if (offset > 0) {
      const previous = slots[startIndex + offset - 1];
      if (!previous) {
        return false;
      }
      const gap = Math.abs(Date.parse(current.validFrom) - Date.parse(previous.validTo));
      if (gap > CONTIGUOUS_TOLERANCE_MS) {
        return false;
      }
    }
  }
  return true;
}

export function findCheapestWindow(
  slots: readonly TariffSlot[],
  durationHours: number
): CheapestWindow | null {
  if (!Number.isFinite(durationHours) || durationHours <= 0) {
    return null;
  }
  const slotCount = Math.round(durationHours * 2);
  if (slotCount <= 0 || slots.length < slotCount) {
    return null;
  }

  let bestIndex = -1;
  let bestAvg = Number.POSITIVE_INFINITY;

  for (let i = 0; i <= slots.length - slotCount; i++) {
    if (!isContiguousSlice(slots, i, slotCount)) {
      continue;
    }
    let sum = 0;
    for (let offset = 0; offset < slotCount; offset++) {
      const slot = slots[i + offset];
      if (slot) {
        sum += slot.pricePence;
      }
    }
    const avg = sum / slotCount;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIndex = i;
    }
  }

  if (bestIndex < 0) {
    return null;
  }

  const first = slots[bestIndex];
  const last = slots[bestIndex + slotCount - 1];
  if (!first || !last) {
    return null;
  }

  const averagePence = roundTwo(bestAvg);
  const summary = summarizeSlots(slots, first.validFrom);

  return {
    start: first.validFrom,
    end: last.validTo,
    durationHours,
    slotCount,
    averagePence,
    savingVsDayMeanPence:
      summary.dayMeanPence !== null ? roundTwo(summary.dayMeanPence - averagePence) : null,
    savingVsPeakPence:
      summary.peakMeanPence !== null ? roundTwo(summary.peakMeanPence - averagePence) : null,
  };
}

export function summarizeSlots(slots: readonly TariffSlot[], nowUtc: string): DaySummary {
  const nowMs = Date.parse(nowUtc);
  let currentPence: number | null = null;
  let minSlot: TariffSlot | null = null;
  let maxSlot: TariffSlot | null = null;
  const all: number[] = [];
  const midday: number[] = [];
  const night: number[] = [];
  const peak: number[] = [];
  let negativeSlotCount = 0;

  for (const slot of slots) {
    const fromMs = Date.parse(slot.validFrom);
    const toMs = Date.parse(slot.validTo);
    if (!Number.isNaN(nowMs) && fromMs <= nowMs && nowMs < toMs) {
      currentPence = slot.pricePence;
    }
    if (minSlot === null || slot.pricePence < minSlot.pricePence) {
      minSlot = slot;
    }
    if (maxSlot === null || slot.pricePence > maxSlot.pricePence) {
      maxSlot = slot;
    }
    if (slot.pricePence < 0) {
      negativeSlotCount += 1;
    }
    all.push(slot.pricePence);

    const hour = londonHour(slot.validFrom);
    if (hour >= 0 && hour < 6) {
      night.push(slot.pricePence);
    }
    if (hour >= 10 && hour < 16) {
      midday.push(slot.pricePence);
    }
    if (hour >= 16 && hour < 19) {
      peak.push(slot.pricePence);
    }
  }

  return {
    currentPence,
    minSlot,
    maxSlot,
    dayMeanPence: meanOf(all),
    middayMeanPence: meanOf(midday),
    nightMeanPence: meanOf(night),
    peakMeanPence: meanOf(peak),
    negativeSlotCount,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function formatSlotsCsv(
  importSlots: readonly TariffSlot[],
  exportSlots: readonly TariffSlot[]
): string {
  const exportByStart = new Map<string, number>();
  for (const slot of exportSlots) {
    exportByStart.set(slot.validFrom, slot.pricePence);
  }

  const lines = ["valid_from_utc,valid_to_utc,import_p_kwh,export_p_kwh"];
  for (const slot of importSlots) {
    const exp = exportByStart.get(slot.validFrom);
    const cells = [
      slot.validFrom,
      slot.validTo,
      slot.pricePence.toFixed(2),
      exp !== undefined ? exp.toFixed(2) : "",
    ];
    lines.push(cells.map(escapeCsvCell).join(","));
  }
  return `${lines.join("\n")}\n`;
}
