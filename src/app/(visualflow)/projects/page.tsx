import type { Metadata } from "next";
import { ProjectsList } from "@/components/visualflow/projects-list";
import { getPublicConfigurationStatus } from "@/lib/visualflow/config";

export const metadata: Metadata = { title: "分析项目" };

export default function ProjectsPage() {
  return <ProjectsList configured={getPublicConfigurationStatus().supabaseConfigured} />;
}
