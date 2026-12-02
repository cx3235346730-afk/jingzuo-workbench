"use client";

import { useEffect, useState } from "react";
import { selectedCanvasModel, type ModelOption } from "@/lib/canvas-models";
import { loadCanvasModels } from "./canvas-generator-panel";
import { CanvasModelPicker } from "./canvas-model-picker";

export function CanvasGptModelPicker({ kind, value, disabled, onChange, label }: {
  kind: "image" | "text";
  value?: string;
  disabled?: boolean;
  onChange: (key: string) => void;
  label: string;
}) {
  const [models, setModels] = useState<ModelOption[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    loadCanvasModels(kind).then(result => {
      if (!live) return;
      setModels(result.models ?? []);
      setError(result.models?.length ? "" : "此模块当前没有可用的模型。");
    }).catch(reason => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [kind]);
  const key = selectedCanvasModel(models, value)?.modelKey;
  return <><CanvasModelPicker label={label} models={models} value={key} disabled={disabled} videoAccess={false} onChange={onChange} />
    {(error || (models.length > 0 && !key)) && <small role="alert">{error || "所选模型已下线，请重新选择模型。"}</small>}</>;
}
