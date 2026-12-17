import type { WeatherSlot } from "@/lib/agile";

const TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const DAY_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  weekday: "short",
  day: "numeric",
  month: "short",
});

const DAY_KEY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatUkTime(isoUtc: string): string {
  return TIME_FMT.format(new Date(isoUtc));
}

export function formatUkDay(isoUtc: string): string {
  return DAY_FMT.format(new Date(isoUtc));
}

export function ukDayKey(isoUtc: string): string {
  return DAY_KEY_FMT.format(new Date(isoUtc));
}

export function formatPence(value: number | null): string {
  if (value === null) {
    return "n/a";
  }
  return `${value.toFixed(2)}p`;
}

export function findWeatherForSlot(
  slotStartIso: string,
  weatherByHour: ReadonlyMap<string, WeatherSlot>
): WeatherSlot | null {
  const dt = new Date(slotStartIso);
  dt.setUTCMinutes(0, 0, 0);
  return weatherByHour.get(dt.toISOString()) ?? null;
}
