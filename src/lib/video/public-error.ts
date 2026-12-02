/** Extract the provider's generation failure without exposing CLI output. */
export function extractGenerationFailureReason(error: unknown): string | undefined {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const lines = message.replace(/\u001b\[[0-9;]*m/g, "").split(/\r?\n/).reverse();
  for (const line of lines) {
    const reason = line.match(/^\s*(?:生成失败|generation failed)\s*[:：]\s*(.+?)\s*$/i)?.[1]?.trim();
    if (!reason || /https?:\/\/|(?:^|\s)[a-z]:[\\/]|lib\s*tv|liblib|(?:token|authorization|cookie)\s*[:=]|--(?:run|prompt|set)\b/i.test(reason)) continue;
    return reason.slice(0, 400);
  }
  return undefined;
}

export function isWorkspaceAccessError(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /无权访问(?:该|此)?(?:项目|工作区)|(?:API\s*业务失败|接口错误)\s*\[30001\]/i.test(message);
}

export const videoWritebackAuthMessage = "视频服务授权中断，恢复授权后会继续查询原任务，请勿重复提交。";

export function isLibtvAuthorizationError(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /未登录|未授权|请.*登录|登录.*(?:失效|过期)|unauthorized|\b401\b|(?:API\s*业务失败|接口错误)\s*\[10001\]/i.test(message);
}

export function isVideoWritebackAuthError(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return message === videoWritebackAuthMessage || (/写回失败/.test(message) && isLibtvAuthorizationError(message));
}

export function getPublicVideoErrorMessage(error: unknown, fallback: string) {
  const message = error instanceof Error
    ? error.message.trim()
    : typeof error === "string"
      ? error.trim()
      : "";

  if (!message) return fallback;
  if (isVideoWritebackAuthError(message)) return videoWritebackAuthMessage;
  if (isWorkspaceAccessError(message)) return "当前账户无权访问该工作区，请确认账户和项目权限后重试。";
  if (isLibtvAuthorizationError(message)) return "视频服务授权已失效，请联系管理员重新授权。";
  if (/(?:图片|图像)(?:内容)?审核(?:未通过|不通过|失败)/i.test(message)) {
    const reference = message.match(/\bupload\s+["']?参考-(\d{1,2})(?=["'\s]|$)/i)?.[1];
    const index = reference ? Number(reference) : 0;
    return index > 0 && index <= 15
      ? `第 ${index} 个参考素材中的图片未通过 LibTV 审核，请更换或移除该图片后再生成。`
      : "参考图片未通过 LibTV 审核，请检查、更换或移除对应图片后再生成。";
  }
  if (/请求超时|request timeout|timed?\s*out|timeout/i.test(message)) {
    return "视频生成通道请求超时，请点击重试。系统已限制批量并发，降低再次失败概率。";
  }
  if (/fetch failed|request fail|network error|socket hang up|\b(?:ECONNRESET|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ENOTFOUND|EAI_AGAIN|EPIPE|ERR_NETWORK)\b/i.test(message)) {
    return "视频生成通道网络连接中断，请稍后重试。";
  }
  const generationFailure = extractGenerationFailureReason(message);
  if (generationFailure) return generationFailure;
  if (/lib\s*tv|liblib/i.test(message)) {
    return /login|登录|认证|凭证/i.test(message)
      ? "视频生成服务连接已失效，请联系管理员重新连接。"
      : "视频生成服务暂时不可用，请稍后重试。";
  }
  return message;
}
