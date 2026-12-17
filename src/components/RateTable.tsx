"use client";

import { useMemo, useState } from "react";
import { londonHour, type CheapestWindow, type TariffSlot, type WeatherSlot } from "@/lib/agile";
import {
  findWeatherForSlot,
  formatPence,
  formatUkDay,
  formatUkTime,
  ukDayKey,
} from "@/components/format";

interface RateTableProps {
  readonly importSlots: readonly TariffSlot[];
  readonly exportSlots: readonly TariffSlot[];
  readonly weatherSlots: readonly WeatherSlot[];
  readonly cheapest: CheapestWindow | null;
}

type SlotFilter = "all" | "today" | "tomorrow" | "cheap";

export function RateTable({
  importSlots,
  exportSlots,
  weatherSlots,
  cheapest,
}: RateTableProps) {
  const [filter, setFilter] = useState<SlotFilter>("all");

  const dayKeys = useMemo(() => {
    const unique: string[] = [];
    for (const slot of importSlots) {
      const key = ukDayKey(slot.validFrom);
      if (!unique.includes(key)) {
        unique.push(key);
      }
    }
    return unique;
  }, [importSlots]);

  const exportByStart = useMemo(() => {
    const map = new Map<string, number>();
    for (const slot of exportSlots) {
      map.set(slot.validFrom, slot.pricePence);
    }
    return map;
  }, [exportSlots]);

  const weatherByHour = useMemo(() => {
    const map = new Map<string, WeatherSlot>();
    for (const item of weatherSlots) {
      map.set(item.hourUtc, item);
    }
    return map;
  }, [weatherSlots]);

  const filtered = useMemo(() => {
    const todayKey = dayKeys[0];
    const tomorrowKey = dayKeys[1];
    return importSlots.filter((slot) => {
      if (filter === "today" && todayKey) {
        return ukDayKey(slot.validFrom) === todayKey;
      }
      if (filter === "tomorrow" && tomorrowKey) {
        return ukDayKey(slot.validFrom) === tomorrowKey;
      }
      if (filter === "cheap") {
        return slot.pricePence < 15;
      }
      return true;
    });
  }, [importSlots, dayKeys, filter]);

  const cheapestStartMs = cheapest ? Date.parse(cheapest.start) : -1;
  const cheapestEndMs = cheapest ? Date.parse(cheapest.end) : -1;

  const filterButtons: ReadonlyArray<{ readonly id: SlotFilter; readonly label: string }> = [
    { id: "all", label: `All slots (${importSlots.length})` },
    ...(dayKeys[0] ? [{ id: "today" as const, label: "Today" }] : []),
    ...(dayKeys[1] ? [{ id: "tomorrow" as const, label: "Tomorrow" }] : []),
    { id: "cheap", label: "Under 15p" },
  ];

  return (
    <section className="rounded-lg border border-neutral-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-neutral-900">Half-hourly schedule</h2>
        <div className="flex flex-wrap gap-1.5">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                filter === btn.id
                  ? "bg-neutral-900 text-white"
                  : "border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-h-[420px] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 border-b border-neutral-200 bg-neutral-50 text-neutral-600">
            <tr>
              <th className="px-4 py-2.5 font-medium">UK time</th>
              <th className="px-4 py-2.5 font-medium">Import</th>
              <th className="px-4 py-2.5 font-medium">Export</th>
              <th className="px-4 py-2.5 font-medium">Solar / cloud</th>
              <th className="px-4 py-2.5 font-medium">Band</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 tabular-nums">
            {filtered.map((slot) => {
              const exp = exportByStart.get(slot.validFrom) ?? null;
              const weather = findWeatherForSlot(slot.validFrom, weatherByHour);
              const slotMs = Date.parse(slot.validFrom);
              const inCheapest =
                cheapestStartMs >= 0 && slotMs >= cheapestStartMs && slotMs < cheapestEndMs;
              const hour = londonHour(slot.validFrom);
              const isPeak = hour >= 16 && hour < 19;

              return (
                <tr key={slot.validFrom} className="hover:bg-neutral-50/70">
                  <td className="px-4 py-2 text-neutral-800">
                    <span className="text-neutral-500">{formatUkDay(slot.validFrom)}</span>{" "}
                    <span className="font-medium">
                      {formatUkTime(slot.validFrom)} to {formatUkTime(slot.validTo)}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-2 font-semibold ${
                      slot.pricePence < 0
                        ? "text-emerald-700"
                        : isPeak
                          ? "text-amber-700"
                          : "text-neutral-900"
                    }`}
                  >
                    {formatPence(slot.pricePence)}
                  </td>
                  <td className="px-4 py-2 text-teal-800">{formatPence(exp)}</td>
                  <td className="px-4 py-2 text-neutral-600">
                    {weather && weather.shortwaveWm2 !== null
                      ? `${Math.round(weather.shortwaveWm2)} W/m2, ${weather.cloudCoverPct ?? 0}% cloud`
                      : "n/a"}
                  </td>
                  <td className="px-4 py-2">
                    {slot.pricePence < 0 ? (
                      <span className="inline-block rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        Negative
                      </span>
                    ) : inCheapest ? (
                      <span className="inline-block rounded bg-[#2447d6]/10 px-2 py-0.5 text-[11px] font-medium text-[#2447d6]">
                        Cheapest
                      </span>
                    ) : isPeak ? (
                      <span className="inline-block rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        Peak
                      </span>
                    ) : (
                      <span className="text-neutral-400">Standard</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-neutral-500">
                  No slots match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
