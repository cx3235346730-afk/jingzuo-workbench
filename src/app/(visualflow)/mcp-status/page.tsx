import Link from "next/link";
import type { Metadata } from "next";
import { McpStatusPanel } from "@/components/visualflow/mcp-status-panel";

export const metadata: Metadata = { title: "市场数据连接" };
export default function McpStatusPage() { return <><div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6"><Link className="text-sm underline" href="/?view=chuhaijiang&workspace=1">管理出海匠连接</Link></div><McpStatusPanel /></>; }
