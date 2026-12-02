import type { Metadata } from "next";
import { ProjectReport } from "@/components/visualflow/project-report";
import { getPublicConfigurationStatus } from "@/lib/visualflow/config";

export const metadata: Metadata = { title: "视觉分析报告" };
type Props = { params: Promise<{ id: string }> };
export default async function ProjectPage({ params }: Props) { const { id } = await params; return <ProjectReport projectId={id} configured={getPublicConfigurationStatus().supabaseConfigured} />; }
