import type { Metadata } from "next";
import { MarketAnalysisWorkspace } from "@/components/visualflow/market-analysis-workspace";

export const metadata: Metadata = { title: "市场视觉分析" };

export default function WorkspacePage() {
  return <MarketAnalysisWorkspace />;
}
