import { NextResponse } from "next/server";
import { buildVideoScriptInstructions, DEFAULT_VIDEO_SCRIPT_MODEL, getVideoScriptTypeLabel, resolveVideoScriptSettings, resolveVideoScriptTiming } from "@/lib/video/script-plan";
import { defaultVideoDraftSettings, videoDraftSettingOptions, videoModelOptions } from "@/lib/video/composer-settings";
import { buildVideoScriptUserContent, resolveScriptReferenceImages, SCRIPT_REFERENCE_MAX_COUNT, SCRIPT_REQUEST_MAX_BYTES } from "@/server/lib/video/script-reference-input";
import { readServerConfig } from "@/server/lib/config";
import { callOpenAIChat, ChatHttpError } from "@/server/lib/providers/openai";
import type { ChatWireMessage } from "@/server/lib/providers/types";
import { getVideoModelOption } from "@/lib/video/model-catalog";
import { buildTvcProductAnalysisInstructions, buildTvcEvidenceHandoff, parseTvcProductAnalysis, formatTvcProductAnalysis, parseTvcStoryboard, type TvcProductAnalysis } from "@/lib/video/tvc-product-analysis";
import { parseScriptPlanWithPromptRepair } from "@/server/lib/video/script-prompt-repair";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > SCRIPT_REQUEST_MAX_BYTES) return NextResponse.json({ error: `本次产品图片合计超出上传限制。请重新选择图片，网站会自动优化大图；每次最多 ${SCRIPT_REFERENCE_MAX_COUNT} 张。` }, { status: 413 });
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > SCRIPT_REQUEST_MAX_BYTES) return NextResponse.json({ error: `本次产品图片合计超出上传限制。请重新选择图片，网站会自动优化大图；每次最多 ${SCRIPT_REFERENCE_MAX_COUNT} 张。` }, { status: 413 });
    let body: { requirement?: unknown; ratio?: unknown; quality?: unknown; videoModel?: unknown; type?: unknown; customType?: unknown; totalSeconds?: unknown; referenceImages?: unknown };
    try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "请求格式不正确，请重试。" }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "请求格式不正确。" }, { status: 400 });
    const requirement = typeof body.requirement === "string" ? body.requirement.trim() : "";
    let timing;
    let scriptSettings;
    let references;
    let userContent;
    try {
      scriptSettings = resolveVideoScriptSettings(body.type, body.customType, body.totalSeconds);
      timing = resolveVideoScriptTiming(requirement, scriptSettings.totalSeconds, scriptSettings.type);
      references = resolveScriptReferenceImages(body.referenceImages);
      userContent = buildVideoScriptUserContent(requirement, references, getVideoScriptTypeLabel(scriptSettings), timing.totalSeconds);
    } catch (failure) { return NextResponse.json({ error: failure instanceof Error ? failure.message : "脚本设置不正确。" }, { status: 400 }); }
    const ratio = body.ratio ?? defaultVideoDraftSettings.ratio;
    const quality = body.quality ?? defaultVideoDraftSettings.quality;
    const videoModel = body.videoModel ?? defaultVideoDraftSettings.model;
    if (typeof ratio !== "string" || !videoDraftSettingOptions.ratio.some(option => option.value === ratio)
      || typeof quality !== "string" || !(getVideoModelOption(typeof videoModel === "string" ? videoModel : "")?.qualities ?? videoDraftSettingOptions.quality).some(option => option.value === quality)
      || typeof videoModel !== "string" || !videoModelOptions.some(option => option.value === videoModel)) return NextResponse.json({ error: "视频比例、清晰度或模型设置无效，请重新选择。" }, { status: 400 });
    const outputSettings = { ratio, quality, model: videoModel };
    const configured = readServerConfig();
    const model = process.env.VIDEO_SCRIPT_MODEL?.trim() || DEFAULT_VIDEO_SCRIPT_MODEL;
    if (!model.startsWith("gpt-")) return NextResponse.json({ error: "视频脚本分析需要配置 GPT 模型。" }, { status: 503 });
    const context = { referenceImageCount: references.length, videoModelLabel: videoModelOptions.find(option => option.value === videoModel)!.label, quality, ratio, totalSeconds: timing.totalSeconds };
    // One deadline covers both phases. Analysing a script never submits a video task.
    const deadline = AbortSignal.timeout(540_000);
    const signal = AbortSignal.any([request.signal, deadline]);
    let productAnalysis: TvcProductAnalysis | undefined;
    if (scriptSettings.type === "tvc") {
      const analysis = await callOpenAIChat({ ...configured, provider: "openai", chatModel: model }, {
        messages: [{ role: "system", content: buildTvcProductAnalysisInstructions(context) }, { role: "user", content: userContent }],
        maxContextMessages: 2, signal, reasoningEffort: "high", upstreamTimeoutMs: 240_000, maxOutputTokens: 12_000,
      });
      productAnalysis = parseTvcProductAnalysis(analysis.text, references.length, { requireCreativeTreatment: true });
    }
    const messages: ChatWireMessage[] = [
      { role: "system", content: buildVideoScriptInstructions(timing, ratio, scriptSettings, context) + (productAnalysis ? `\n\n${buildTvcEvidenceHandoff(productAnalysis, timing.totalSeconds)}` : "") },
      { role: "user", content: userContent },
    ];
    const response = await callOpenAIChat({ ...configured, provider: "openai", chatModel: model }, {
      messages, maxContextMessages: 2, signal, reasoningEffort: "high", upstreamTimeoutMs: 540_000,
      maxOutputTokens: Math.min(60_000, (scriptSettings.type === "tvc" ? 20_000 : 12_000) + timing.segments.length * 1400),
    });
    const scriptPlan = await parseScriptPlanWithPromptRepair({
      text: response.text, timing, model: response.model, settings: scriptSettings, outputSettings, requirement, productAnalysis, signal,
      requireFullPrompt: true,
      generateCorrections: async (repairMessages, issueCount) => {
        const repaired = await callOpenAIChat({ ...configured, provider: "openai", chatModel: model }, {
          messages: repairMessages, maxContextMessages: 2, signal, reasoningEffort: "medium", upstreamTimeoutMs: 120_000,
          maxOutputTokens: Math.min(16_000, 8_000 + issueCount * 1400),
        });
        return repaired.text;
      },
    });
    if (productAnalysis) {
      scriptPlan.productAnalysis = productAnalysis;
      scriptPlan.analysis = formatTvcProductAnalysis(productAnalysis);
      scriptPlan.storyboard = parseTvcStoryboard(response.text, productAnalysis, timing.totalSeconds);
      scriptPlan.referenceImageCount = references.length;
    }
    return NextResponse.json({ scriptPlan, model: response.model });
  } catch (failure) {
    const status = failure instanceof ChatHttpError ? failure.status : 502;
    const error = failure instanceof ChatHttpError ? failure.message : failure instanceof Error && /方案|提示词/.test(failure.message) ? failure.message : "脚本分析服务暂时不可用，请稍后重试。";
    return NextResponse.json({ error }, { status });
  }
}
