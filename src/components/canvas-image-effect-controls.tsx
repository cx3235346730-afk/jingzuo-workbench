"use client";

import { canvasLightingPresets, canvasScenePresets, type CanvasImageEffect } from "@/lib/canvas-image-effects";
import styles from "./canvas-image-effect-controls.module.css";

export function CanvasImageEffectControls({ effect, disabled, onChange }: {
  effect: CanvasImageEffect;
  disabled: boolean;
  onChange: (effect: CanvasImageEffect) => void;
}) {
  return (
    <fieldset className={styles.controls} disabled={disabled}>
      <legend>{({ angles: "机位控制", scene: "场景替换", detail: "高清重绘", lighting: "光影控制" })[effect.kind]}</legend>
      {effect.kind === "angles" ? <>
        <label>输出形式
          <select aria-label="输出形式" value={effect.mode} onChange={event => onChange({ ...effect, mode: event.target.value as typeof effect.mode })}>
            <option value="orbit">四个独立角度 · 4 张</option>
            <option value="single">自定义机位 · 1 张</option>
            <option value="three-view">主体三视图 · 1 张</option>
            <option value="grid-nine">多机位九宫格 · 1 张</option>
          </select>
        </label>
        {effect.mode === "single" ? <>
          <label className={styles.range}>水平环绕 <output>{effect.azimuth}°</output>
            <input aria-label="水平环绕" type="range" min={-180} max={180} step={15} value={effect.azimuth} onChange={event => onChange({ ...effect, azimuth: Number(event.target.value) })} />
            <small>左侧 −90° · 正面 0° · 右侧 90° · 背面 ±180°</small>
          </label>
          <label className={styles.range}>俯仰机位 <output>{effect.elevation}°</output>
            <input aria-label="俯仰机位" type="range" min={-45} max={60} step={5} value={effect.elevation} onChange={event => onChange({ ...effect, elevation: Number(event.target.value) })} />
            <small>负值仰拍 · 0° 平视 · 正值俯拍</small>
          </label>
        </> : null}
        {effect.mode === "orbit" || effect.mode === "single" ? <label>景别
          <select aria-label="景别" value={effect.distance} onChange={event => onChange({ ...effect, distance: event.target.value as typeof effect.distance })}>
            <option value="close">近景 · 主体细节</option><option value="medium">中景 · 完整主体</option><option value="wide">远景 · 环境空间</option>
          </select>
        </label> : null}
        <p>{effect.mode === "orbit" ? "以同一原图分别生成正面、左前、右前、背面，结果按机位顺序排列。" : effect.mode === "single" ? "机位参数会转换为图生图指令；这是 AI 视角重建，不是精确的 3D 旋转。" : effect.mode === "three-view" ? "同一画面呈现正面、侧面、背面，保持主体身份和尺度一致。" : "同一画面包含 3×3 个不同机位，统一主体、光线与色调。"}</p>
      </> : null}
      {effect.kind === "scene" ? <>
        <label>场景类型
          <select aria-label="场景类型" value={effect.preset} onChange={event => onChange({ ...effect, preset: event.target.value as typeof effect.preset })}>
            {canvasScenePresets.map(preset => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
          </select>
        </label>
        <label>场景细节{effect.preset === "custom" ? "" : "（选填）"}
          <textarea aria-label="场景细节" value={effect.description} onChange={event => onChange({ ...effect, description: event.target.value })} placeholder="例如：浅橡木餐桌，右侧落地窗，午后暖光，远处有柔焦绿植" onKeyDown={event => event.stopPropagation()} />
        </label>
        <p>保留选中图片的主体，只重新创作环境，并匹配透视、光线、反射和接触阴影。</p>
      </> : null}
      {effect.kind === "detail" ? <>
        <label>重绘方式
          <select aria-label="重绘方式" value={effect.mode} onChange={event => onChange({ ...effect, mode: event.target.value as typeof effect.mode })}>
            <option value="faithful">保真还原 · 尽量不改变原图</option><option value="enhance">细节增强 · 优化纹理与材质</option>
          </select>
        </label>
        <p>保留构图、主体与已有文字，修复模糊和压缩伪影。由当前图片模型重绘，并非无损超分辨率。</p>
      </> : null}
      {effect.kind === "lighting" ? <>
        <label>光照风格
          <select aria-label="光照风格" value={effect.preset} onChange={event => onChange({ ...effect, preset: event.target.value as typeof effect.preset })}>
            {canvasLightingPresets.map(preset => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
          </select>
        </label>
        <p>保持原场景和构图，重新设计主光、反射与阴影，保留真实材质和产品颜色。</p>
      </> : null}
    </fieldset>
  );
}
