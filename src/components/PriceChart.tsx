"use client";

import { useMemo, useState } from "react";
import { londonHour, type CheapestWindow, type TariffSlot, type WeatherSlot } from "@/lib/agile";
import { findWeatherForSlot, formatPence, formatUkDay, formatUkTime } from "@/components/format";

interface PriceChartProps {
  readonly importSlots: readonly TariffSlot[];
  readonly exportSlots: readonly TariffSlot[];
  readonly weatherSlots: readonly WeatherSlot[];
  readonly cheapest: CheapestWindow | null;
}

const SVG_WIDTH = 920;
const SVG_HEIGHT = 270;
const PAD_LEFT = 46;
const PAD_RIGHT = 14;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;

export function PriceChart({
  importSlots,
  exportSlots,
  weatherSlots,
  cheapest,
}: PriceChartProps) {
  const [showExport, setShowExport] = useState(true);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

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

  const { minVal, maxVal, zeroY, plotWidth, plotHeight } = useMemo(() => {
    const values = importSlots.map((s) => s.pricePence);
    if (showExport) {
      for (const s of exportSlots) {
        values.push(s.pricePence);
      }
    }
    const rawMin = values.length > 0 ? Math.min(0, ...values) : 0;
    const rawMax = values.length > 0 ? Math.max(15, ...values) : 35;
    const lo = Math.floor(rawMin / 5) * 5;
    const hi = Math.ceil((rawMax + 2) / 5) * 5;
    const pw = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
    const ph = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const span = Math.max(hi - lo, 5);
    const zy = PAD_TOP + ((hi - 0) / span) * ph;
    return { minVal: lo, maxVal: hi, zeroY: zy, plotWidth: pw, plotHeight: ph };
  }, [importSlots, exportSlots, showExport]);

  if (importSlots.length === 0) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
        No published half-hourly rates were returned for this window.
      </div>
    );
  }

  const span = Math.max(maxVal - minVal, 5);
  const yFor = (val: number) => PAD_TOP + ((maxVal - val) / span) * plotHeight;
  const stepWidth = plotWidth / importSlots.length;
  const barWidth = Math.max(stepWidth - 1.5, 2);

  const cheapestStartMs = cheapest ? Date.parse(cheapest.start) : -1;
  const cheapestEndMs = cheapest ? Date.parse(cheapest.end) : -1;

  const activeIndex =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < importSlots.length
      ? hoverIndex
      : null;
  const activeSlot = activeIndex !== null ? importSlots[activeIndex] ?? null : null;
  const activeExport = activeSlot ? exportByStart.get(activeSlot.validFrom) ?? null : null;
  const activeWeather = activeSlot ? findWeatherForSlot(activeSlot.validFrom, weatherByHour) : null;

  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];
  if (!yTicks.includes(0) && minVal < 0 && maxVal > 0) {
    yTicks.push(0);
  }

  const exportPoints = showExport
    ? importSlots
        .map((slot, idx) => {
          const val = exportByStart.get(slot.validFrom);
          if (val === undefined) return null;
          const x = PAD_LEFT + idx * stepWidth + stepWidth / 2;
          return `${x.toFixed(1)},${yFor(val).toFixed(1)}`;
        })
        .filter((pt): pt is string => pt !== null)
        .join(" ")
    : "";

  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">
            Half-hourly prices (p/kWh, UK local time)
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
            {activeSlot
              ? `${formatUkDay(activeSlot.validFrom)} ${formatUkTime(activeSlot.validFrom)} to ${formatUkTime(activeSlot.validTo)}: Import ${formatPence(activeSlot.pricePence)}${activeExport !== null ? `, Export ${formatPence(activeExport)}` : ""}${activeWeather?.shortwaveWm2 !== null && activeWeather?.shortwaveWm2 !== undefined ? `, Solar ${Math.round(activeWeather.shortwaveWm2)} W/m2 (${activeWeather.cloudCoverPct ?? 0}% cloud)` : ""}`
              : "Move pointer over any bar for exact price and solar irradiance"}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-neutral-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#2447d6]" />
            Cheapest window
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-600" />
            Peak 16:00 to 19:00
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            Negative
          </span>
          {exportSlots.length > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-neutral-800">
              <input
                type="checkbox"
                checked={showExport}
                onChange={(event) => setShowExport(event.target.checked)}
                className="h-3.5 w-3.5 rounded border-neutral-300 accent-teal-700"
              />
              Outgoing export line
            </label>
          )}
        </div>
      </div>

      <div className="mt-3 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="h-auto w-full min-w-[640px] select-none"
          role="img"
          aria-label="Half-hourly Octopus Agile unit rates chart"
          onMouseLeave={() => setHoverIndex(null)}
        >
          {yTicks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  x2={SVG_WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke={tick === 0 ? "#a3a3a3" : "#f0f0f0"}
                  strokeWidth={tick === 0 ? 1.2 : 1}
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-neutral-500 text-[10px] tabular-nums"
                >
                  {tick}p
                </text>
              </g>
            );
          })}

          {importSlots.map((slot, idx) => {
            const x = PAD_LEFT + idx * stepWidth + 0.75;
            const slotMs = Date.parse(slot.validFrom);
            const inCheapest =
              cheapestStartMs >= 0 && slotMs >= cheapestStartMs && slotMs < cheapestEndMs;
            const hour = londonHour(slot.validFrom);
            const isPeak = hour >= 16 && hour < 19;

            const top = slot.pricePence >= 0 ? yFor(slot.pricePence) : zeroY;
            const bottom = slot.pricePence >= 0 ? zeroY : yFor(slot.pricePence);
            const height = Math.max(bottom - top, 1.5);

            let fill = "#525252";
            if (slot.pricePence < 0) {
              fill = "#059669";
            } else if (inCheapest) {
              fill = "#2447d6";
            } else if (isPeak) {
              fill = "#d97706";
            }

            const isHovered = activeIndex === idx;
            const labelTime = formatUkTime(slot.validFrom);
            const showTick =
              labelTime === "00:00" ||
              labelTime === "06:00" ||
              labelTime === "12:00" ||
              labelTime === "16:00" ||
              labelTime === "19:00";

            return (
              <g key={slot.validFrom}>
                {isPeak && (
                  <rect
                    x={PAD_LEFT + idx * stepWidth}
                    y={PAD_TOP}
                    width={stepWidth}
                    height={plotHeight}
                    fill="#fef3c7"
                    opacity={0.45}
                  />
                )}
                {inCheapest && (
                  <rect
                    x={PAD_LEFT + idx * stepWidth}
                    y={PAD_TOP}
                    width={stepWidth}
                    height={plotHeight}
                    fill="#2447d6"
                    opacity={0.07}
                  />
                )}
                <rect
                  x={x}
                  y={top}
                  width={barWidth}
                  height={height}
                  rx={1}
                  fill={fill}
                  opacity={activeIndex === null || isHovered ? 0.92 : 0.45}
                  onMouseEnter={() => setHoverIndex(idx)}
                  onFocus={() => setHoverIndex(idx)}
                  tabIndex={0}
                />
                {showTick && (
                  <text
                    x={PAD_LEFT + idx * stepWidth + stepWidth / 2}
                    y={SVG_HEIGHT - 12}
                    textAnchor="middle"
                    className="fill-neutral-500 text-[10px] tabular-nums"
                  >
                    {labelTime === "00:00" ? formatUkDay(slot.validFrom) : labelTime}
                  </text>
                )}
              </g>
            );
          })}

          {showExport && exportPoints.length > 0 && (
            <polyline
              fill="none"
              stroke="#0f766e"
              strokeWidth={1.75}
              strokeLinejoin="round"
              points={exportPoints}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
    </section>
  );
}
