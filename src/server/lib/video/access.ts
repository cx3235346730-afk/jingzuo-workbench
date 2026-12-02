import { parseJsonOutput, runLibtv } from "./libtv";
import { isLibtvAuthorizationError } from "@/lib/video/public-error";
import type { CloudCatalog } from "../../../lib/video-model-selection";

let checkingAccount: Promise<CloudCatalog> | undefined;

export function readCloudCatalog(): Promise<CloudCatalog> {
  checkingAccount ??= verifyCloudAccount().finally(() => { checkingAccount = undefined; });
  return checkingAccount;
}

// "status" checks local credentials. "account info" also verifies them with LibTV.
async function verifyCloudAccount(): Promise<CloudCatalog> {
  try {
    const status = parseJsonOutput<{ auth?: { loggedIn?: boolean } }>((await runLibtv(["status"], { timeoutMs: 8000 })).stdout);
    if (status.auth?.loggedIn !== true) return { authorized: false, reason: "未授权 LibTV" };
    const account = parseJsonOutput<{ user?: { uuid?: string }; activeAccount?: { accountId?: number } }>(
      (await runLibtv(["account", "info"], { timeoutMs: 12000 })).stdout,
    );
    const authorized = Boolean(account.user?.uuid && account.activeAccount?.accountId != null);
    return { authorized, reason: authorized ? "" : "未授权 LibTV" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const reason = isLibtvAuthorizationError(message) ? "未授权 LibTV"
      : /ENOENT|CLI 未安装/.test(message) ? "未安装 LibTV CLI" : "暂时无法确认 LibTV 授权，请重新打开菜单检查";
    return { authorized: false, reason };
  }
}
