import sharp from "sharp";
import { isCanvasEraseSelection, maxErasePixels, type CanvasEraseSelection, type EraseStroke } from "@/lib/canvas-image-erase";
import type { ParsedReferenceImage } from "./references";

const tileSize = 1024;

// Give the model a square detail view with context. A selection near the edge of a
// tall or wide original needs padding, not a change in the object's proportions.
function editGeometry({ width, height, strokes }: CanvasEraseSelection, replacing: boolean) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  // A single dab may identify a whole object. Leave room for its new silhouette
  // and contact shadow while keeping separate strokes local to their targets.
  const minReach = Math.max(12, Math.min(width, height) * (replacing ? .22 : .10));
  const reaches = strokes.map(({ diameter, points }) => {
    let x0 = width, y0 = height, x1 = 0, y1 = 0;
    for (const [x, y] of points) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    const span = diameter + Math.max(x1 - x0, y1 - y0);
    const reach = Math.max(minReach, span * .85);
    const context = diameter / 2 + reach * 1.45;
    left = Math.min(left, x0 - context); top = Math.min(top, y0 - context);
    right = Math.max(right, x1 + context); bottom = Math.max(bottom, y1 + context);
    return reach;
  });
  const side = Math.ceil(Math.max(192, right - left, bottom - top));
  const w = Math.min(width, side), h = Math.min(height, side);
  const region = {
    left: Math.max(0, Math.min(width - w, Math.floor((left + right - w) / 2))),
    top: Math.max(0, Math.min(height - h, Math.floor((top + bottom - h) / 2))),
    width: w, height: h,
  };
  return { region, reaches };
}

function strokeShape({ diameter, points }: EraseStroke, reach: number) {
  const radius = diameter / 2 + reach;
  return points.length === 1
    ? `<circle cx="${points[0][0]}" cy="${points[0][1]}" r="${radius}" fill="white"/>`
    : `<polyline points="${points.join(" ")}" fill="none" stroke="white" stroke-width="${radius * 2}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// Register small camera shifts against unedited edges before blending. A soft
// mask alone produces a double edge when the model moves a face or a tabletop.
function alignErasePatch(source: Buffer, edited: Buffer, allowed: Buffer, width: number, height: number) {
  const radius = Math.min(32, Math.floor(Math.min(width, height) / 12));
  if (radius < 4) return edited;
  const luminance = (pixels: Buffer) => {
    const values = Buffer.alloc(width * height);
    for (let i = 0; i < values.length; i++) {
      const at = i * 4;
      values[i] = (77 * pixels[at] + 150 * pixels[at + 1] + 29 * pixels[at + 2]) >> 8;
    }
    return values;
  };
  const before = luminance(source), after = luminance(edited);
  const arm = 4, vertical = arm * width;
  const margin = radius + arm, stride = Math.max(6, Math.floor(Math.max(width, height) / 70));
  const anchors: { i: number; dx: number; dy: number }[] = [];
  for (let y = margin; y < height - margin; y += stride) {
    for (let x = margin; x < width - margin; x += stride) {
      const i = y * width + x;
      if ([i, i - arm, i + arm, i - vertical, i + vertical].some(p => allowed[p] || source[p * 4 + 3] !== 255)) continue;
      const dx = before[i + arm] - before[i - arm], dy = before[i + vertical] - before[i - vertical];
      if (Math.abs(dx) + Math.abs(dy) >= 12) anchors.push({ i, dx, dy });
    }
  }
  if (anchors.length < 32) return edited;
  const errorAt = (x: number, y: number) => {
    let sum = 0;
    const offset = y * width + x;
    for (const { i, dx, dy } of anchors) {
      const k = i + offset;
      if (edited[k * 4 + 3] !== 255) { sum += 80; continue; }
      const error = Math.abs(after[k + arm] - after[k - arm] - dx) + Math.abs(after[k + vertical] - after[k - vertical] - dy);
      sum += Math.min(64, error) + Math.min(64, Math.abs(after[k] - before[i])) * .25;
    }
    return sum / anchors.length;
  };
  const baseline = errorAt(0, 0);
  if (baseline < 5) return edited;
  let best = baseline, dx = 0, dy = 0;
  const check = (x: number, y: number) => {
    const error = errorAt(x, y);
    if (error < best || (error === best && x * x + y * y < dx * dx + dy * dy)) { best = error; dx = x; dy = y; }
  };
  for (let y = -radius; y <= radius; y += 4) for (let x = -radius; x <= radius; x += 4) check(x, y);
  const coarseX = dx, coarseY = dy;
  for (let y = Math.max(-radius, coarseY - 3); y <= Math.min(radius, coarseY + 3); y++) {
    for (let x = Math.max(-radius, coarseX - 3); x <= Math.min(radius, coarseX + 3); x++) check(x, y);
  }
  // Ambiguous or unrelated redraws must never displace an otherwise valid patch.
  if (best > 22 || best > baseline * .65 || baseline - best < 5) return edited;
  const aligned = Buffer.from(source);
  const left = Math.max(0, -dx), right = Math.min(width, width - dx);
  for (let y = Math.max(0, -dy); y < Math.min(height, height - dy); y++) {
    const row = (y + dy) * width + dx;
    edited.copy(aligned, (y * width + left) * 4, (row + left) * 4, (row + right) * 4);
  }
  return aligned;
}

// Estimate small exposure/colour shifts from opaque, protected context only.
function contextDrift(source: Buffer, edited: Buffer, allowed: Buffer) {
  const channels = Array.from({ length: 3 }, () => new Uint32Array(511));
  let count = 0;
  for (let i = 0; i < allowed.length; i += 11) {
    const at = i * 4;
    if (allowed[i] || source[at + 3] !== 255 || edited[at + 3] !== 255) continue;
    for (let c = 0; c < 3; c++) channels[c][255 + edited[at + c] - source[at + c]]++;
    count++;
  }
  return channels.map(histogram => {
    if (count < 32) return 0;
    let total = 0;
    const median = histogram.findIndex(n => (total += n) >= count / 2) - 255;
    return Math.abs(median) <= 18 ? median : 0;
  });
}

export async function prepareCanvasErase(image: ParsedReferenceImage, selection: CanvasEraseSelection) {
  if (!isCanvasEraseSelection(selection)) throw new Error("涂抹选区无效，请重新涂抹。");
  const original = await sharp(Buffer.from(await image.blob.arrayBuffer()), { limitInputPixels: maxErasePixels })
    .rotate().toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = original.info;
  if (width !== selection.width || height !== selection.height) throw new Error("参考图尺寸已变化，请重新打开涂抹工具。");
  const replacing = Boolean(selection.replacementText?.trim());
  const { region, reaches } = editGeometry(selection, replacing);
  const scale = tileSize / Math.max(region.width, region.height);
  const w = Math.max(1, Math.round(region.width * scale)), h = Math.max(1, Math.round(region.height * scale));
  const left = Math.floor((tileSize - w) / 2), top = Math.floor((tileSize - h) / 2);
  const padding = { left, top, right: tileSize - w - left, bottom: tileSize - h - top };
  const tile = await sharp(original.data, { raw: { width, height, channels } }).extract(region)
    .resize(w, h, { fit: "fill" }).extend({ ...padding, extendWith: "copy" }).png().toBuffer();
  const content = { left, top, width: w, height: h };
  const mono = { width: w, height: h, channels: 1 as const };
  const marks = async (reachFraction: number, rasterWidth = w, rasterHeight = h) => {
    const shapes = selection.strokes.map((stroke, i) => strokeShape(stroke, reaches[i] * reachFraction));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${rasterWidth}" height="${rasterHeight}" viewBox="${region.left} ${region.top} ${region.width} ${region.height}" preserveAspectRatio="none">${shapes.join("")}</svg>`;
    return sharp(Buffer.from(svg)).extractChannel("alpha").raw().toBuffer();
  };
  const [brush, allowed, inner] = await Promise.all([marks(0), marks(1), marks(.68)]);
  if (!brush.some(alpha => alpha > 0)) throw new Error("请先涂抹图片中需要编辑的区域。");
  const guideAlpha = Buffer.from(brush.map(alpha => Math.round(alpha * .58)));
  const overlay = await sharp({ create: { width: w, height: h, channels: 3, background: "#9675ff" } })
    .joinChannel(guideAlpha, { raw: mono }).png().toBuffer();
  const guide = await sharp(tile).composite([{ input: overlay, left, top }]).png().toBuffer();
  const maskAlpha = Buffer.alloc(tileSize * tileSize, 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (allowed[y * w + x]) maskAlpha[(y + top) * tileSize + x + left] = 0;
  }
  const mask = await sharp({ create: { width: tileSize, height: tileSize, channels: 3, background: "white" } })
    .joinChannel(maskAlpha, { raw: { width: tileSize, height: tileSize, channels: 1 } }).png().toBuffer();

  async function merge(edited: Buffer) {
    const returned = sharp(edited, { limitInputPixels: maxErasePixels }).rotate();
    const metadata = await returned.metadata();
    if (!metadata.width || !metadata.height || Math.abs(metadata.width / metadata.height - 1) > 0.025) {
      throw new Error("修图模型返回的画面比例与选区不符，请重试。");
    }
    const square = await returned.resize(tileSize, tileSize, { fit: "fill" }).png().toBuffer();
    const [clean, returnedPixels] = await Promise.all([tile, square].map(image => sharp(image).extract(content).toColourspace("srgb").ensureAlpha().raw().toBuffer()));
    const changed = alignErasePatch(clean, returnedPixels, allowed, w, h);
    const drift = contextDrift(clean, changed, allowed);
    // Fade within the model's editable margin, not across the object the user marked.
    const sigma = Math.max(1, Math.min(28, Math.min(...reaches) * scale * .12));
    const blend = await sharp(inner, { raw: mono }).blur(sigma).greyscale().raw().toBuffer();
    let hasClearSource = false, keptClearBackground = false;
    for (let i = 0; i < blend.length; i++) {
      const at = i * 4;
      if (replacing && clean[at + 3] === 0) {
        hasClearSource = true;
        if (returnedPixels[at + 3] === 0) keptClearBackground = true;
      }
      let difference = Math.abs(changed[at + 3] - clean[at + 3]);
      for (let c = 0; c < 3; c++) {
        changed[at + c] = Math.min(255, Math.max(0, changed[at + c] - drift[c]));
        difference = Math.max(difference, Math.abs(changed[at + c] - clean[at + c]));
      }
      // Where the model preserved the background, retain its original full-resolution detail.
      blend[i] = Math.round(Math.max(brush[i], Math.min(blend[i], allowed[i])) * Math.min(1, difference / 4));
    }
    const [coverage, patch, flattenedBackgroundMask] = await Promise.all([
      sharp(blend, { raw: mono }).resize(region.width, region.height, { fit: "fill", kernel: "linear" }).greyscale().raw().toBuffer(),
      sharp(changed, { raw: { width: w, height: h, channels: 4 } }).resize(region.width, region.height, { fit: "fill" }).raw().toBuffer(),
      // An opaque model return cannot distinguish a new silhouette from its
      // flat background. Keep the original cutout beyond explicitly painted pixels.
      hasClearSource && !keptClearBackground ? marks(0, region.width, region.height) : undefined,
    ]);
    for (let y = 0; y < region.height; y++) {
      for (let x = 0; x < region.width; x++) {
        const i = y * region.width + x;
        const src = i * 4, dst = ((region.top + y) * width + region.left + x) * 4;
        const clear = original.data[dst + 3] === 0;
        const alpha = clear && flattenedBackgroundMask ? Math.min(coverage[i], flattenedBackgroundMask[i]) : coverage[i];
        if (alpha === 0 || (!replacing && clear)) continue;
        const weight = alpha / 255;
        const oldAlpha = original.data[dst + 3] * (1 - weight), newAlpha = patch[src + 3] * weight;
        const a = oldAlpha + newAlpha;
        for (let c = 0; c < 3; c++) original.data[dst + c] = a ? Math.round((original.data[dst + c] * oldAlpha + patch[src + c] * newAlpha) / a) : 0;
        original.data[dst + 3] = Math.round(a);
      }
    }
    return sharp(original.data, { raw: { width, height, channels } }).png().toBuffer();
  }
  return { reference: { blob: new Blob([new Uint8Array(tile)], { type: "image/png" }), filename: "source.png" },
    guide: { blob: new Blob([new Uint8Array(guide)], { type: "image/png" }), filename: "target-guide.png" },
    mask: new Blob([new Uint8Array(mask)], { type: "image/png" }), size: `${tileSize}x${tileSize}`, merge };
}
