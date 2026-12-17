import { londonHour, parseOctopusRates, type TariffSlot, type WeatherSlot } from "@/lib/agile";
import { getRegionMeta, type RegionCode, type RegionMeta } from "@/lib/regions";

export const OCTOPUS_API_ROOT = "https://api.oegb-kraken.energy/v1";
export const IMPORT_PRODUCT = "AGILE-24-10-01";
export const EXPORT_PRODUCT = "AGILE-OUTGOING-19-05-13";
export const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";

const REQUEST_TIMEOUT_MS = 10_000;

export class UpstreamFeedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpstreamFeedError";
  }
}

export interface AgileFeedResponse {
  readonly region: RegionMeta;
  readonly fetchedAt: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly importSlots: readonly TariffSlot[];
  readonly exportSlots: readonly TariffSlot[];
  readonly weatherSlots: readonly WeatherSlot[];
  readonly warnings: readonly string[];
}

function londonDayWindowUtc(now: Date, days: number): { readonly from: Date; readonly to: Date } {
  const ukDateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const utcMidnight = new Date(`${ukDateStr}T00:00:00.000Z`);
  // During BST, 00:00 Europe/London is 23:00 UTC on the prior day.
  const hourAtUtcMidnight = londonHour(utcMidnight.toISOString());
  const londonMidnightUtc =
    hourAtUtcMidnight === 1
      ? new Date(utcMidnight.getTime() - 60 * 60 * 1000)
      : utcMidnight;
  const to = new Date(londonMidnightUtc.getTime() + days * 24 * 60 * 60 * 1000);
  return { from: londonMidnightUtc, to };
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 900 },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new UpstreamFeedError(`Upstream returned HTTP ${response.status}`);
  }
  return response.json();
}

export function parseOpenMeteoHourly(payload: unknown): readonly WeatherSlot[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }
  const hourly = (payload as { hourly?: unknown }).hourly;
  if (!hourly || typeof hourly !== "object") {
    return [];
  }
  const record = hourly as Record<string, unknown>;
  const times = Array.isArray(record.time) ? record.time : [];
  const rad = Array.isArray(record.shortwave_radiation) ? record.shortwave_radiation : [];
  const cloud = Array.isArray(record.cloud_cover) ? record.cloud_cover : [];
  const temp = Array.isArray(record.temperature_2m) ? record.temperature_2m : [];

  const asNum = (arr: readonly unknown[], index: number): number | null => {
    const val = arr[index];
    return typeof val === "number" && Number.isFinite(val) ? val : null;
  };

  const slots: WeatherSlot[] = [];
  for (let i = 0; i < times.length; i++) {
    const rawTime = times[i];
    if (typeof rawTime !== "string") {
      continue;
    }
    const iso = rawTime.endsWith("Z") ? rawTime : `${rawTime}:00.000Z`;
    const parsedMs = Date.parse(iso);
    if (Number.isNaN(parsedMs)) {
      continue;
    }
    slots.push({
      hourUtc: new Date(parsedMs).toISOString(),
      shortwaveWm2: asNum(rad, i),
      cloudCoverPct: asNum(cloud, i),
      tempC: asNum(temp, i),
    });
  }
  return slots;
}

export async function loadAgileFeed(
  region: RegionCode,
  days = 2,
  now = new Date()
): Promise<AgileFeedResponse> {
  const meta = getRegionMeta(region);
  const { from, to } = londonDayWindowUtc(now, days);
  const qs = new URLSearchParams({
    period_from: from.toISOString(),
    period_to: to.toISOString(),
    page_size: "200",
  }).toString();

  const importUrl = `${OCTOPUS_API_ROOT}/products/${IMPORT_PRODUCT}/electricity-tariffs/E-1R-${IMPORT_PRODUCT}-${region}/standard-unit-rates/?${qs}`;
  const exportUrl = `${OCTOPUS_API_ROOT}/products/${EXPORT_PRODUCT}/electricity-tariffs/E-1R-${EXPORT_PRODUCT}-${region}/standard-unit-rates/?${qs}`;
  const weatherParams = new URLSearchParams({
    latitude: meta.latitude.toString(),
    longitude: meta.longitude.toString(),
    hourly: "shortwave_radiation,cloud_cover,temperature_2m",
    timezone: "UTC",
    forecast_days: String(Math.min(Math.max(days, 1), 3)),
  }).toString();
  const weatherUrl = `${OPEN_METEO_URL}?${weatherParams}`;

  const [importRes, exportRes, weatherRes] = await Promise.allSettled([
    fetchJson(importUrl),
    fetchJson(exportUrl),
    fetchJson(weatherUrl),
  ]);

  if (importRes.status === "rejected") {
    throw new UpstreamFeedError("Octopus Agile import rates could not be loaded.");
  }

  const warnings: string[] = [];
  const importSlots = parseOctopusRates(importRes.value);
  let exportSlots: readonly TariffSlot[] = [];
  let weatherSlots: readonly WeatherSlot[] = [];

  if (exportRes.status === "fulfilled") {
    exportSlots = parseOctopusRates(exportRes.value);
  } else {
    warnings.push("Agile Outgoing export rates could not be loaded right now.");
  }

  if (weatherRes.status === "fulfilled") {
    weatherSlots = parseOpenMeteoHourly(weatherRes.value);
  } else {
    warnings.push("Open-Meteo weather forecast could not be loaded right now.");
  }

  return {
    region: meta,
    fetchedAt: now.toISOString(),
    periodFrom: from.toISOString(),
    periodTo: to.toISOString(),
    importSlots,
    exportSlots,
    weatherSlots,
    warnings,
  };
}
