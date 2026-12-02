import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { generatedImagesDir } from "../paths";

const GENERATED_IMAGE_FILENAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}\.(?:png|jpe?g|webp|gif)$/i;

export type GeneratedImageAsset = {
  buffer: Buffer<ArrayBuffer>;
  contentType: string;
};

export function resolveGeneratedImagePath(filename: string) {
  if (!GENERATED_IMAGE_FILENAME.test(filename) || path.basename(filename) !== filename || filename.includes("..")) {
    return null;
  }

  const filePath = path.join(generatedImagesDir, filename);
  return filePath.startsWith(`${generatedImagesDir}${path.sep}`) ? filePath : null;
}

export function getGeneratedImageContentType(filename: string) {
  const extension = path.extname(filename).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".webp") return "image/webp";
  if (extension === ".gif") return "image/gif";
  return "image/png";
}

export async function readGeneratedImageAsset(filename: string): Promise<GeneratedImageAsset | null> {
  const filePath = resolveGeneratedImagePath(filename);
  if (!filePath) return null;

  try {
    return {
      buffer: (await readFile(filePath)) as Buffer<ArrayBuffer>,
      contentType: getGeneratedImageContentType(filename),
    };
  } catch {
    return null;
  }
}

export async function generatedImageExists(filename: string) {
  const filePath = resolveGeneratedImagePath(filename);
  if (!filePath) return false;

  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}
