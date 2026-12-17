# uk-agile-explorer

Live UK Octopus Agile tariff explorer built with Next.js App Router, TypeScript, and Tailwind CSS.

The app fetches live half-hourly import (`AGILE-24-10-01`) and outgoing export (`AGILE-OUTGOING-19-05-13`) unit rates from Octopus Energy's public Kraken endpoints, pairs them with Open-Meteo hourly solar irradiance and cloud cover for each UK Grid Supply Point region, and finds the cheapest contiguous charging window across any selected duration.

## What it does

Users can pick any of the 14 UK electricity regions (`A` to `P`, excluding `I` and `O`) directly or enter a UK postcode, which resolves to its Grid Supply Point region via Octopus's GSP endpoint and `postcodes.io`. All half-hourly calculations run on pure, unit-tested TypeScript helpers: direct-debit rate filtering, `Europe/London` midnight and peak window classification (`00:00 to 06:00` night, `10:00 to 16:00` midday, `16:00 to 19:00` peak), contiguous sliding-window search that refuses to bridge data gaps, and CSV export.

API routes validate query parameters with Zod and apply `Cache-Control: public, s-maxage=900, stale-while-revalidate=1800` at the edge. If export tariffs or weather forecasts fail upstream, the main Agile import view still loads with a plain warning rather than failing the whole page.

## Companion Python library

The tariff parsing rules and UK region/outage logic grew out of work packaged in [uk-energy-feeds](https://github.com/louiscross/uk-energy-feeds), an async Python package covering Octopus accounts, Hildebrand Bright smart meters, DNO planned outages, and Met Office warnings.

## Local development

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Licensed under the MIT License (see [LICENSE](LICENSE)).
