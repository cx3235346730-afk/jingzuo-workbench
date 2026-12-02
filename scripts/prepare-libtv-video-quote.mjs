// Configure an explicit quotation draft only. This never submits a generation.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";
import { libtvVideoModels } from "../src/lib/video/model-catalog.ts";

const [project, node, indexText, durationOverride, qualityOverride, imageNode] = process.argv.slice(2);
const model = libtvVideoModels[Number(indexText)];
if (!project || !node || !model) throw new Error("Provide the quotation project UUID, node key and model index.");
const binary = process.env.LIBTV_BIN || path.join(os.homedir(), ".libtv", process.platform === "win32" ? "libtv.exe" : "libtv");
const exec = promisify(execFile);
const { stdout } = await exec(binary, ["model", model.value]);
const schema = JSON.parse(stdout).schema;
const properties = schema.properties;
const modeItems = properties.modeType?.items || {};
const mode = imageNode || model.requiresReference ? ["singleImage2video", "image2video", "frames2video", "mixed2video"].find(key => modeItems[key]?.[0] <= 1 && modeItems[key]?.[1] >= 1) : "text2video";
const args = ["node", node, "-p", project, "-s", `model=${model.label}`, "-s", `modeType=${mode}`, "-s", "count=1"];
if (imageNode) args.push("--left", imageNode);
const activeSettings = Array.isArray(schema.config.settings) ? schema.config.settings : schema.config.settings[mode] || [];
const field = (...keys) => activeSettings.find(key => keys.includes(properties[key]?.originalField || key)) || keys.find(key => key in properties);
const resolution = field("resolution", "quality");
const ratio = field("ratio", "aspectRatio", "aspect_ratio");
const quality = qualityOverride || properties[resolution]?.default || model.defaultQuality;
const qualityOptions = properties[resolution]?.enum || [];
const matchingQuality = qualityOptions.find(item => [typeof item === "object" ? item.value : item, typeof item === "object" ? item.displayName : item].some(value => String(value).toLowerCase() === String(quality).toLowerCase())) || qualityOptions[0];
const qualityValue = typeof matchingQuality === "object" ? matchingQuality.value : matchingQuality || quality;
if (resolution) args.push("-s", `${resolution}=${qualityValue}`);
if (ratio) {
  const ratioOption = properties[ratio].enum?.[0];
  const ratioValue = properties[ratio].default ?? (typeof ratioOption === "object" ? ratioOption.value : ratioOption);
  if (ratioValue !== undefined) args.push("-s", `${ratio}=${ratioValue}`);
}
const duration = Number(durationOverride || model.duration.default);
if (!model.duration.fromMedia) args.push("-s", `duration=${duration}`);
if (properties.enableSound) args.push("-s", `enableSound=${properties.enableSound.default}`);
await exec(binary, args);
console.log(JSON.stringify({ index: Number(indexText), modelKey: model.value, modelName: model.label, quality: String(qualityValue).toLowerCase(), duration, mode, sound: properties.enableSound?.default || null }));
