import path from "node:path";

/**
 * Centralised filesystem locations used by the server layer.
 *
 * Keeping these in one place means every API route resolves the same
 * canonical directories (data/, public/generated-images/, ...) and we never
 * accidentally hardcode a relative path that breaks under `output: standalone`.
 */
export const projectRoot = process.cwd();

export const dataDir = path.join(projectRoot, "data");
export const publicDir = path.join(projectRoot, "public");
export const generatedImagesDir = path.join(publicDir, "generated-images");
export const workspaceAssetsDir = path.join(publicDir, "workspace-assets");
export const videoReferencesDir = path.join(dataDir, "video-references");

export const workspaceFile = path.join(dataDir, "qyh-workspace.json");
export const workspaceBackupFile = path.join(dataDir, "qyh-workspace.backup.json");
export const creativeRecordsFile = path.join(dataDir, "qyh-creative-records.json");
export const creativeRecordsBackupFile = path.join(dataDir, "qyh-creative-records.backup.json");
export const videoRecordsFile = path.join(dataDir, "qyh-video-records.json");
export const videoRecordsBackupFile = path.join(dataDir, "qyh-video-records.backup.json");
export const videoDownloadRecoveryFile = path.join(dataDir, "qyh-video-download-recovery.json");
export const videoAnalysisTasksFile = path.join(dataDir, "qyh-video-analysis-tasks.json");
export const videoAnalysisTasksBackupFile = path.join(dataDir, "qyh-video-analysis-tasks.backup.json");

/**
 * Resolves an in-request URL/path (one of `/generated-images/...`,
 * `/workspace-assets/...`, any other public asset, or an absolute file path)
 * to a real on-disk path **only if it stays inside `publicDir`**. This is the
 * single trust boundary that prevents path traversal when reading assets.
 */
export function resolvePublicAssetPath(url: string): string | null {
  if (!url.startsWith("/")) return null;

  const relativePath = decodeURIComponent(url.split("?")[0]!.split("#")[0]!).replace(/^\/+/, "");
  const absolutePath = path.resolve(publicDir, relativePath);

  return absolutePath.startsWith(`${publicDir}${path.sep}`) ? absolutePath : null;
}
