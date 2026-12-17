import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { OCTOPUS_API_ROOT } from "@/lib/feeds";
import { getRegionMeta, normalizePostcode, parseGspRegion } from "@/lib/regions";

const PostcodeSchema = z.object({
  postcode: z
    .string()
    .trim()
    .min(5, "Enter a full UK postcode.")
    .max(10, "Postcode is too long."),
});

interface OctopusGspPayload {
  readonly results?: ReadonlyArray<{ readonly group_id?: unknown }>;
}

interface PostcodesIoPayload {
  readonly result?: {
    readonly admin_district?: unknown;
    readonly latitude?: unknown;
    readonly longitude?: unknown;
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const raw = request.nextUrl.searchParams.get("postcode") ?? "";
  const parsed = PostcodeSchema.safeParse({ postcode: raw });
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a full UK postcode." }, { status: 400 });
  }

  const formatted = normalizePostcode(parsed.data.postcode);
  if (!formatted) {
    return NextResponse.json({ error: "That does not look like a UK postcode." }, { status: 400 });
  }

  const compact = formatted.replace(/\s+/g, "");
  const [gspRes, pcRes] = await Promise.allSettled([
    fetch(`${OCTOPUS_API_ROOT}/industry/grid-supply-points/?postcode=${encodeURIComponent(formatted)}`, {
      signal: AbortSignal.timeout(8_000),
    }),
    fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(compact)}`, {
      signal: AbortSignal.timeout(8_000),
    }),
  ]);

  if (gspRes.status === "rejected" || !gspRes.value.ok) {
    return NextResponse.json(
      { error: "Grid supply point lookup could not be reached." },
      { status: 502 }
    );
  }

  const gspJson = (await gspRes.value.json()) as OctopusGspPayload;
  const firstGroupId = gspJson.results?.[0]?.group_id;
  const region = typeof firstGroupId === "string" ? parseGspRegion(firstGroupId) : null;
  if (!region) {
    return NextResponse.json(
      { error: `No electricity region found for ${formatted}.` },
      { status: 404 }
    );
  }

  const meta = getRegionMeta(region);
  let adminDistrict: string | null = null;
  let latitude = meta.latitude;
  let longitude = meta.longitude;

  if (pcRes.status === "fulfilled" && pcRes.value.ok) {
    const pcJson = (await pcRes.value.json()) as PostcodesIoPayload;
    if (typeof pcJson.result?.admin_district === "string") {
      adminDistrict = pcJson.result.admin_district;
    }
    if (typeof pcJson.result?.latitude === "number" && typeof pcJson.result?.longitude === "number") {
      latitude = Math.round(pcJson.result.latitude * 10) / 10;
      longitude = Math.round(pcJson.result.longitude * 10) / 10;
    }
  }

  return NextResponse.json({
    postcode: formatted,
    region: meta.code,
    regionName: meta.name,
    dno: meta.dno,
    adminDistrict,
    latitude,
    longitude,
  });
}
