"use client";

import { useRouter } from "next/navigation";
import { MarketAnalysisPanel } from "@/components/visualflow/market-analysis-panel";

export function MarketAnalysisWorkspace() {
  const router = useRouter();

  return <MarketAnalysisPanel onBack={() => router.push("/")} />;
}
