export const REGION_CODES = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "J",
  "K",
  "L",
  "M",
  "N",
  "P",
] as const;

export type RegionCode = (typeof REGION_CODES)[number];

export interface RegionMeta {
  readonly code: RegionCode;
  readonly name: string;
  readonly dno: string;
  readonly latitude: number;
  readonly longitude: number;
}

export const UK_REGIONS: Readonly<Record<RegionCode, RegionMeta>> = {
  A: {
    code: "A",
    name: "Eastern England",
    dno: "UK Power Networks",
    latitude: 52.2,
    longitude: 0.1,
  },
  B: {
    code: "B",
    name: "East Midlands",
    dno: "National Grid",
    latitude: 52.9,
    longitude: -1.1,
  },
  C: {
    code: "C",
    name: "London",
    dno: "UK Power Networks",
    latitude: 51.5,
    longitude: -0.1,
  },
  D: {
    code: "D",
    name: "Merseyside and North Wales",
    dno: "SP Energy Networks",
    latitude: 53.3,
    longitude: -3.0,
  },
  E: {
    code: "E",
    name: "West Midlands",
    dno: "National Grid",
    latitude: 52.5,
    longitude: -1.9,
  },
  F: {
    code: "F",
    name: "North East England",
    dno: "Northern Powergrid",
    latitude: 54.9,
    longitude: -1.6,
  },
  G: {
    code: "G",
    name: "North West England",
    dno: "SP Electricity North West",
    latitude: 53.6,
    longitude: -2.5,
  },
  H: {
    code: "H",
    name: "Southern England",
    dno: "SSEN",
    latitude: 51.0,
    longitude: -1.3,
  },
  J: {
    code: "J",
    name: "South East England",
    dno: "UK Power Networks",
    latitude: 51.2,
    longitude: 0.5,
  },
  K: {
    code: "K",
    name: "South Wales",
    dno: "National Grid",
    latitude: 51.6,
    longitude: -3.4,
  },
  L: {
    code: "L",
    name: "South West England",
    dno: "National Grid",
    latitude: 50.7,
    longitude: -3.5,
  },
  M: {
    code: "M",
    name: "Yorkshire",
    dno: "Northern Powergrid",
    latitude: 53.8,
    longitude: -1.5,
  },
  N: {
    code: "N",
    name: "South and Central Scotland",
    dno: "SP Energy Networks",
    latitude: 55.9,
    longitude: -3.5,
  },
  P: {
    code: "P",
    name: "North Scotland",
    dno: "SSEN",
    latitude: 57.5,
    longitude: -4.2,
  },
};

const VALID_SET: ReadonlySet<string> = new Set(REGION_CODES);
const UK_POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/;

export function isValidRegion(value: string): value is RegionCode {
  return VALID_SET.has(value.trim().toUpperCase());
}

export function getRegionMeta(code: RegionCode): RegionMeta {
  return UK_REGIONS[code];
}

export function parseGspRegion(groupId: string): RegionCode | null {
  const trimmed = groupId.trim().toUpperCase().replace(/^_/, "");
  return isValidRegion(trimmed) ? trimmed : null;
}

export function normalizePostcode(raw: string): string | null {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!UK_POSTCODE_RE.test(compact)) {
    return null;
  }
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}
