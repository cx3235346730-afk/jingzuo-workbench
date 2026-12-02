import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import * as z from "zod/v4";
import { generateImages, type ImageRequest, type ImageResult } from "@/server/lib/image/generate";
import { resolvePublicAssetPath } from "@/server/lib/paths";

const promptSchema = z.string().trim().min(1).max(12_000).describe("用于生成或编辑图片的详细提示词");
const countSchema = z.number().int().min(1).max(4).optional().describe("生成图片数量，默认 1，最多 4");
const sizePresetSchema = z.enum(["1k", "2k", "4k"]).optional().describe("输出分辨率档位");
const aspectSchema = z.enum(["square", "landscape", "portrait"]).optional().describe("画面方向");

function publicImageUrl(relativeUrl: string) {
  const baseUrl = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  return baseUrl ? `${baseUrl}${relativeUrl}` : relativeUrl;
}

async function resultToMcpContent(result: ImageResult): Promise<CallToolResult> {
  const imageContent = await Promise.all(
    result.images.map(async (image) => {
      const filePath = resolvePublicAssetPath(image.url);
      if (!filePath) return null;
      const bytes = await readFile(filePath).catch(() => null);
      if (!bytes) return null;
      return {
        type: "image" as const,
        data: bytes.toString("base64"),
        mimeType: "image/png",
      };
    }),
  );

  const images = result.images.map((image) => ({
    url: publicImageUrl(image.url),
    width: image.width,
    height: image.height,
    upscaled: image.upscaled,
  }));
  const structuredContent = {
    model: result.model,
    orchestrationModel: result.orchestrationModel,
    apiStyle: result.apiStyle,
    size: result.size,
    usedReference: result.usedReference,
    fallbackUsed: result.fallbackUsed,
    images,
  };

  return {
    content: [
      {
        type: "text",
        text: `已生成 ${images.length} 张图片。模型：${result.model}；尺寸：${result.size}。`,
      },
      ...imageContent.filter((item): item is NonNullable<typeof item> => Boolean(item)),
    ],
    structuredContent,
  };
}

function toolError(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : "图片生成失败，请稍后重试。";
  return {
    isError: true,
    content: [{ type: "text", text: message }],
  };
}

async function runImageTool(request: ImageRequest) {
  try {
    return await resultToMcpContent(await generateImages(request));
  } catch (error) {
    return toolError(error);
  }
}

const imageToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

export function createImageMcpServer() {
  const server = new McpServer({
    name: "ai-workbench-image-generator",
    version: "1.0.0",
  });

  server.registerTool(
    "generate_images",
    {
      title: "生成图片",
      description: "使用 GPT Image 根据文字提示生成一张或多张图片，并返回可直接显示的 PNG 图片内容。",
      inputSchema: {
        prompt: promptSchema,
        count: countSchema,
        sizePreset: sizePresetSchema,
        aspect: aspectSchema,
      },
      annotations: imageToolAnnotations,
    },
    async ({ prompt, count, sizePreset, aspect }) =>
      runImageTool({ prompt, count, sizePreset, aspect }),
  );

  server.registerTool(
    "edit_image",
    {
      title: "编辑图片",
      description: "根据提示词编辑一张此前生成的图片，或编辑以 data URL 提供的 PNG/JPEG 参考图。",
      inputSchema: {
        prompt: promptSchema,
        referenceImage: z
          .string()
          .min(1)
          .max(48 * 1024 * 1024)
          .refine(
            (value) => value.startsWith("/generated-images/") || /^data:image\/(?:png|jpeg|webp);base64,/i.test(value),
            "referenceImage 必须是 /generated-images/ 路径或 PNG/JPEG/WebP data URL",
          )
          .describe("参考图路径或 data URL"),
        referenceName: z.string().trim().min(1).max(200).optional().describe("参考图名称"),
        count: countSchema,
        sizePreset: sizePresetSchema,
        aspect: aspectSchema,
      },
      annotations: imageToolAnnotations,
    },
    async ({ prompt, referenceImage, referenceName, count, sizePreset, aspect }) =>
      runImageTool({
        prompt,
        count,
        sizePreset,
        aspect,
        referenceImages: [{ dataUrl: referenceImage, name: referenceName }],
        requireReference: true,
      }),
  );

  return server;
}
