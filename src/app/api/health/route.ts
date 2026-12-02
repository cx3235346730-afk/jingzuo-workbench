import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { constants } from "node:fs";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const dataDir = path.join(process.cwd(), "data");
  let storageReady = true;

  try {
    await mkdir(dataDir, { recursive: true });
    await access(dataDir, constants.R_OK | constants.W_OK);
  } catch {
    storageReady = false;
  }

  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  const openAiKey = process.env.OPENAI_API_KEY;
  const chatConfigured = Boolean(openAiKey || process.env.ANTHROPIC_AUTH_TOKEN);
  let gatewayReady = chatConfigured;

  if (provider === "openai" && openAiKey) {
    const baseUrl = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/+$/, "");
    try {
      const response = await fetch(`${baseUrl}/models`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${openAiKey}` },
        signal: AbortSignal.timeout(4_000),
      });
      gatewayReady = response.ok;
    } catch {
      gatewayReady = false;
    }
  }

  const chatReady = chatConfigured && gatewayReady;
  const imageReady = Boolean(openAiKey && process.env.IMAGE_MODEL && gatewayReady);
  const status = storageReady && chatReady && imageReady ? "ok" : "degraded";

  return NextResponse.json(
    {
      status,
      services: {
        chat: chatReady,
        image: imageReady,
        workspace: storageReady,
      },
      checkedAt: Date.now(),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
