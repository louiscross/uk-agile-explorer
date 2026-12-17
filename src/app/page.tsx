import { AgileExplorer } from "@/components/AgileExplorer";
import { loadAgileFeed, type AgileFeedResponse } from "@/lib/feeds";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let initialData: AgileFeedResponse | null = null;
  let initialError: string | null = null;

  try {
    initialData = await loadAgileFeed("G", 2);
  } catch {
    initialError = "Initial Agile tariff fetch failed. Use Retry or pick a region to try again.";
  }

  return <AgileExplorer initialData={initialData} initialError={initialError} />;
}
