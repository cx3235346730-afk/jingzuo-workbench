import { getCurrentUser } from "@/lib/supabase/server";
import { getPublicConfigurationStatus } from "@/lib/visualflow/config";
import { ConfigurationNotice, VisualFlowShell } from "@/components/visualflow/visualflow-shell";

export default async function VisualFlowLayout({ children }: { children: React.ReactNode }) {
  const [auth, configuration] = await Promise.all([getCurrentUser(), Promise.resolve(getPublicConfigurationStatus())]);
  return (
    <VisualFlowShell configuration={configuration} userEmail={auth.user?.email ?? null}>
      <ConfigurationNotice configuration={configuration} />
      {children}
    </VisualFlowShell>
  );
}
