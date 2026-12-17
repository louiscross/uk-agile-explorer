import type { CheapestWindow, DaySummary } from "@/lib/agile";
import type { RegionMeta } from "@/lib/regions";
import { formatPence, formatUkDay, formatUkTime } from "@/components/format";

interface SummaryStripProps {
  readonly region: RegionMeta;
  readonly summary: DaySummary;
  readonly cheapest: CheapestWindow | null;
  readonly durationHours: number;
}

export function SummaryStrip({
  region,
  summary,
  cheapest,
  durationHours,
}: SummaryStripProps) {
  return (
    <section
      aria-label="Tariff summary"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <div className="text-xs font-medium text-neutral-500">Current half hour</div>
        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">
          {formatPence(summary.currentPence)}
          <span className="ml-1 text-xs font-normal text-neutral-500">/ kWh</span>
        </div>
        <div className="mt-2 text-xs text-neutral-600">
          Region {region.code}: {region.name} ({region.dno})
        </div>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <div className="text-xs font-medium text-neutral-500">Published range</div>
        <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
          <span className="text-2xl font-semibold tracking-tight text-emerald-700">
            {formatPence(summary.minSlot?.pricePence ?? null)}
          </span>
          <span className="text-xs text-neutral-400">to</span>
          <span className="text-2xl font-semibold tracking-tight text-amber-700">
            {formatPence(summary.maxSlot?.pricePence ?? null)}
          </span>
        </div>
        <div className="mt-2 text-xs text-neutral-600 tabular-nums">
          {summary.minSlot
            ? `Low ${formatUkTime(summary.minSlot.validFrom)} (${formatUkDay(summary.minSlot.validFrom)})`
            : "No rate data"}
          {summary.negativeSlotCount > 0
            ? `, ${summary.negativeSlotCount} negative slots`
            : ""}
        </div>
      </div>

      <div className="rounded-lg border border-[#2447d6]/30 bg-white p-4">
        <div className="text-xs font-medium text-[#2447d6]">
          Cheapest {durationHours}h block
        </div>
        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">
          {formatPence(cheapest?.averagePence ?? null)}
          <span className="ml-1 text-xs font-normal text-neutral-500">avg</span>
        </div>
        <div className="mt-2 text-xs text-neutral-600 tabular-nums">
          {cheapest
            ? `${formatUkDay(cheapest.start)} ${formatUkTime(cheapest.start)} to ${formatUkTime(cheapest.end)}`
            : "Not enough contiguous slots"}
          {cheapest && cheapest.savingVsPeakPence !== null
            ? ` (${cheapest.savingVsPeakPence.toFixed(2)}p below peak)`
            : ""}
        </div>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <div className="text-xs font-medium text-neutral-500">Period averages</div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-xs tabular-nums">
          <div>
            <div className="text-neutral-500">Night</div>
            <div className="mt-0.5 font-semibold text-neutral-900">
              {formatPence(summary.nightMeanPence)}
            </div>
          </div>
          <div>
            <div className="text-neutral-500">Midday</div>
            <div className="mt-0.5 font-semibold text-neutral-900">
              {formatPence(summary.middayMeanPence)}
            </div>
          </div>
          <div>
            <div className="text-neutral-500">Peak</div>
            <div className="mt-0.5 font-semibold text-amber-700">
              {formatPence(summary.peakMeanPence)}
            </div>
          </div>
        </div>
        <div className="mt-2 text-[11px] text-neutral-500">
          Night 00:00 to 06:00, midday 10:00 to 16:00, peak 16:00 to 19:00
        </div>
      </div>
    </section>
  );
}
