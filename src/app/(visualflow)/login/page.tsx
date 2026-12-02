import type { Metadata } from "next";
import { LoginPanel } from "@/components/visualflow/login-panel";
import { getPublicConfigurationStatus } from "@/lib/visualflow/config";

export const metadata: Metadata = { title: "登录视觉分析" };

export default function LoginPage() {
  return <LoginPanel configured={getPublicConfigurationStatus().supabaseConfigured} />;
}
