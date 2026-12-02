/**
 * 图片压缩工具 —— 从 qingyehui-home.tsx 抽取共享。
 *
 * 纯函数，无 React 依赖。供对话附件、电商主图生成器、未来其他上传场景复用。
 * 行为与原 home.tsx 模块私有版本完全一致（同样的阈值、同样的 JPEG 质量、
 * 同样的"小图不压缩"短路），只是改成 export 供多组件使用。
 */

export const IMAGE_COMPRESSION_MAX_SIZE = 1280;
export const IMAGE_COMPRESSION_QUALITY = 0.82;
export const IMAGE_COMPRESSION_PASSTHROUGH_MAX_BYTES = 700_000;

export type ImageCompressionOptions = {
  maxSize?: number;
  quality?: number;
  passthroughMaxBytes?: number;
};

/** 用 FileReader 把 Blob 读成 data: URL。 */
export function readFileAsDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("读取附件失败"));
    };
    reader.onerror = () => reject(new Error("读取附件失败"));
    reader.readAsDataURL(file);
  });
}

function loadImage(file: File) {
  const objectUrl = URL.createObjectURL(file);

  return new Promise<{ image: HTMLImageElement; dispose: () => void }>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve({
      image,
      dispose: () => {
        image.src = "";
        URL.revokeObjectURL(objectUrl);
      },
    });
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("图片压缩失败"));
    };
    image.src = objectUrl;
  });
}

function canvasToDataUrl(canvas: HTMLCanvasElement, mimeType: "image/png" | "image/jpeg", quality: number) {
  return new Promise<string>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("图片压缩失败"));
        return;
      }

      void readFileAsDataUrl(blob).then(resolve, reject);
    }, mimeType, quality);
  });
}

/**
 * 压缩上传的图片：
 * - 默认只缩不放（长边超过 1280px 才缩）
 * - 默认小图（≤700KB 且无需缩放）直接返回原图，避免质量损失
 * - JPEG 异步编码；其他格式保留 alpha 通道编码为 PNG，避免透明产品图变成黑底
 */
export async function compressImageAttachment(file: File, options: ImageCompressionOptions = {}) {
  const maxSize = options.maxSize ?? IMAGE_COMPRESSION_MAX_SIZE;
  const quality = options.quality ?? IMAGE_COMPRESSION_QUALITY;
  const passthroughMaxBytes = options.passthroughMaxBytes ?? IMAGE_COMPRESSION_PASSTHROUGH_MAX_BYTES;
  const { image, dispose } = await loadImage(file);

  try {
    const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));

    if (scale >= 1 && file.size <= passthroughMaxBytes) {
      return {
        dataUrl: await readFileAsDataUrl(file),
        mimeType: file.type || "image/jpeg",
        name: file.name,
      };
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("图片压缩失败");

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // The default transparent canvas becomes black when encoded as JPEG. Keep
    // alpha for formats that may contain cut-out products or translucent edges.
    const mimeType = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    const dataUrl = await canvasToDataUrl(canvas, mimeType, quality);
    canvas.width = 1;
    canvas.height = 1;

    return {
      dataUrl,
      mimeType,
      name: `${file.name.replace(/\.[^.]+$/, "") || "reference"}.${mimeType === "image/png" ? "png" : "jpg"}`,
    };
  } finally {
    dispose();
  }
}
