"use client";

import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  findCheapestWindow,
  formatSlotsCsv,
  summarizeSlots,
} from "@/lib/agile";
import type { AgileFeedResponse } from "@/lib/feeds";
import { REGION_CODES, UK_REGIONS, type RegionCode } from "@/lib/regions";
import { PriceChart } from "@/components/PriceChart";
import { RateTable } from "@/components/RateTable";
import { SummaryStrip } from "@/components/SummaryStrip";
import { formatUkTime } from "@/components/format";

interface AgileExplorerProps {
  readonly initialData: AgileFeedResponse | null;
  readonly initialError: string | null;
}

const DURATION_OPTIONS = [1, 2, 3, 4, 6] as const;

export function AgileExplorer({ initialData, initialError }: AgileExplorerProps) {
  const [feed, setFeed] = useState<AgileFeedResponse | null>(initialData);
  const [selectedRegion, setSelectedRegion] = useState<RegionCode>(
    initialData?.region.code ?? "G"
  );
  const [durationHours, setDurationHours] = useState<number>(3);
  const [postcodeInput, setPostcodeInput] = useState("");
  const [postcodeNote, setPostcodeNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const loadRegion = useCallback(async (region: RegionCode) => {
    setSelectedRegion(region);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/agile?region=${region}&days=2`);
      const body = (await res.json()) as AgileFeedResponse | { error?: string };
      if (!res.ok || !("importSlots" in body)) {
        const message = "error" in body && body.error ? body.error : "Failed to load Agile rates.";
        setError(message);
        return;
      }
      setFeed(body);
    } catch {
      setError("Network error while fetching Agile rates.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handlePostcodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = postcodeInput.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setPostcodeNote(null);
    try {
      const res = await fetch(`/api/postcode?postcode=${encodeURIComponent(trimmed)}`);
      const body = (await res.json()) as {
        postcode?: string;
        region?: RegionCode;
        regionName?: string;
        adminDistrict?: string | null;
        error?: string;
      };
      if (!res.ok || !body.region) {
        setError(body.error ?? "Postcode could not be matched to a UK electricity region.");
        setLoading(false);
        return;
      }
      const place = body.adminDistrict ? `${body.adminDistrict}, ` : "";
      setPostcodeNote(`${body.postcode}: ${place}Region ${body.region} (${body.regionName})`);
      await loadRegion(body.region);
    } catch {
      setError("Network error while looking up postcode.");
      setLoading(false);
    }
  };

  const summary = useMemo(() => {
    if (!feed) return null;
    return summarizeSlots(feed.importSlots, feed.fetchedAt);
  }, [feed]);

  const cheapest = useMemo(() => {
    if (!feed) return null;
    return findCheapestWindow(feed.importSlots, durationHours);
  }, [feed, durationHours]);

  const handleDownloadCsv = () => {
    if (!feed) return;
    const csv = formatSlotsCsv(feed.importSlots, feed.exportSlots);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `octopus-agile-${feed.region.code}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
            UK Agile Tariff Explorer
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Live Octopus Agile Import and Outgoing half-hourly rates paired with Open-Meteo solar
            forecast by UK Grid Supply Point region.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          {feed && (
            <span className="tabular-nums">Updated {formatUkTime(feed.fetchedAt)} UK</span>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={!feed || feed.importSlots.length === 0}
            className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 font-medium text-neutral-800 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </header>

      <section
        aria-label="Controls"
        className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-neutral-700">
            <span>GSP region</span>
            <select
              value={selectedRegion}
              onChange={(event) => void loadRegion(event.target.value as RegionCode)}
              disabled={loading}
              className="rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-900"
            >
              {REGION_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}: {UK_REGIONS[code].name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-medium text-neutral-700">Charge window</span>
            {DURATION_OPTIONS.map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() => setDurationHours(hrs)}
                className={`rounded-md px-2.5 py-1 font-medium tabular-nums transition-colors ${
                  durationHours === hrs
                    ? "bg-[#2447d6] text-white"
                    : "border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                }`}
              >
                {hrs}h
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={(event) => void handlePostcodeSubmit(event)} className="flex items-center gap-2">
          <input
            type="text"
            value={postcodeInput}
            onChange={(event) => setPostcodeInput(event.target.value)}
            placeholder="Postcode (e.g. SW1A 1AA)"
            aria-label="UK postcode"
            className="w-44 rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            Find region
          </button>
        </form>
      </section>

      {postcodeNote && (
        <div className="rounded-md border border-neutral-200 bg-white px-3.5 py-2 text-xs text-neutral-700">
          {postcodeNote}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadRegion(selectedRegion)}
            className="ml-4 font-medium underline"
          >
            Retry
          </button>
        </div>
      )}

      {feed && feed.warnings.length > 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          {feed.warnings.join(" ")}
        </div>
      )}

      {feed && summary && (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
          <SummaryStrip
            region={feed.region}
            summary={summary}
            cheapest={cheapest}
            durationHours={durationHours}
          />
          <PriceChart
            importSlots={feed.importSlots}
            exportSlots={feed.exportSlots}
            weatherSlots={feed.weatherSlots}
            cheapest={cheapest}
          />
          <RateTable
            importSlots={feed.importSlots}
            exportSlots={feed.exportSlots}
            weatherSlots={feed.weatherSlots}
            cheapest={cheapest}
          />
        </div>
      )}

      <footer className="border-t border-neutral-200 pt-4 text-xs text-neutral-500">
        Tariff rates from Octopus Energy public Kraken endpoints (AGILE-24-10-01 and
        AGILE-OUTGOING-19-05-13). Weather and irradiance from Open-Meteo. Postcode lookup via
        postcodes.io.
      </footer>
    </main>
  );
}
