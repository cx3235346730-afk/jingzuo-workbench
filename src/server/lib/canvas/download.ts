import { parseJsonOutput, runLibtv } from "../video/libtv";

type LibtvRunner = typeof runLibtv;

/** The CLI requires the watermark assertion to match the active account. */
export async function downloadLibtvCanvasNode(project: string, node: string, directory: string, run: LibtvRunner = runLibtv) {
  const account = parseJsonOutput<{ activeAccount?: { accountId?: number | string; memberAccount?: { effective?: boolean } | null } }>(
    (await run(["account", "info"], { timeoutMs: 12_000 })).stdout,
  );
  if (account.activeAccount?.accountId == null) throw new Error("无法确认 LibTV 账号状态，请检查登录后重试。");
  const watermark = account.activeAccount.memberAccount?.effective === true ? "false" : "true";
  await run(["download", "-n", node, "-p", project, "-o", directory, "--watermark", watermark], { timeoutMs: 180_000 });
}
