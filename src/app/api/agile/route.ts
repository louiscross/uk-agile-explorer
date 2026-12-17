import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { loadAgileFeed, UpstreamFeedError } from "@/lib/feeds";
import { isValidRegion, type RegionCode } from "@/lib/regions";

const QuerySchema = z.object({
  region: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val): val is RegionCode => isValidRegion(val), {
      message: "Region must be one of A to P (excluding I and O).",
    }),
  days: z.coerce.number().int().min(1).max(2).default(2),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;
  const parsed = QuerySchema.safeParse({
    region: params.get("region") ?? "G",
    days: params.get("days") ?? 2,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid query parameters.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const data = await loadAgileFeed(parsed.data.region, parsed.data.days);
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
      },
    });
  } catch (err) {
    const message =
      err instanceof UpstreamFeedError ? err.message : "Failed to load tariff feeds.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
