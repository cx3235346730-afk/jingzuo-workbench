import type { Metadata } from "next";
import { SettingsPanel } from "@/components/visualflow/settings-panel";
import { getPublicConfigurationStatus } from "@/lib/visualflow/config";

export const metadata: Metadata = { title: "视觉分析设置" };
export default function SettingsPage() { return <SettingsPanel configuration={getPublicConfigurationStatus()} />; }
