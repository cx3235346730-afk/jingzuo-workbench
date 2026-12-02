/** Official LibTV CLI supportModels order and schemas, verified 2026-10-11.
 * Do not regroup this catalog by vendor: order is part of the picker contract. */
export type VideoModelOption = {
  value: string; label: string; description: string; vip: boolean; requiresReference: boolean;
  qualities: Array<{ value: string; label: string }>; defaultQuality: string;
  duration: { min: number; max: number; values: number[]; default: number; fromMedia: boolean };
  pricingRule: string;
};

export const libtvVideoModels: VideoModelOption[] = [
  {
    "value": "star-video2.5",
    "label": "Seedance 2.5",
    "description": "最强视频模型，全能参考，30s音画同步",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 4,
      "max": 30,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": "按秒计价，此模型上传的参考视频时长计入总时长"
  },
  {
    "value": "star-video2.5-draft",
    "label": "Seedance 2.5（样片模式）",
    "description": "480P 低成本试片，满意后直出高清版本",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      }
    ],
    "defaultQuality": "480p",
    "duration": {
      "min": 4,
      "max": 30,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": "按秒计价，此模型上传的参考视频时长计入总时长"
  },
  {
    "value": "star-video2",
    "label": "Seedance 2.0 VIP",
    "description": "最强视频模型，会员专属通道,15s音画同步",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      },
      {
        "value": "4k",
        "label": "4K"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 4,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "wanx3.0",
    "label": "Wan 3.0",
    "description": "全模态参考，支持文档与网页输入，超写实高一致性生成",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 2,
      "max": 30,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "wanx3.0-prime",
    "label": "Wan 3.0 Prime",
    "description": "超快速生成，全模态参考，超写实高一致性",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 2,
      "max": 30,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "vidu-q4",
    "label": "Vidu Q4 Preview",
    "description": "真实情绪表达，大师级镜头调度，2k/4k分辨率直出",
    "vip": true,
    "requiresReference": true,
    "qualities": [
      {
        "value": "540p",
        "label": "540P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      },
      {
        "value": "2k",
        "label": "2K"
      },
      {
        "value": "4k",
        "label": "4K"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 3,
      "max": 16,
      "values": [],
      "default": 8,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "MiniMax-Hailuo-H3",
    "label": "Minimax H3",
    "description": "全模态输入，多参数控制，多场景商用级生成",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "768p",
        "label": "768P"
      },
      {
        "value": "2k",
        "label": "2K"
      }
    ],
    "defaultQuality": "2k",
    "duration": {
      "min": 5,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "MiniMax-Hailuo-H3-Max",
    "label": "Minimax H3 Max",
    "description": "后训练极速视频生成，支持文生、图生及首尾帧控制",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "768p",
        "label": "768P"
      }
    ],
    "defaultQuality": "480p",
    "duration": {
      "min": 5,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "star-video2-fast",
    "label": "Seedance 2.0 Fast VIP",
    "description": "最强视频模型快速版，会员专属通道，15s音画同步",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 4,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "star-video2-mini",
    "label": "Seedance 2.0 Mini",
    "description": "最强视频模型mini版，高性价比生成，15s音画同步",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 4,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "happy-horse-1.1",
    "label": "Happy Horse 1.1",
    "description": "阿里最新视频模型，一致性与视听质量更可控",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 3,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "happy-horse-1",
    "label": "Happy Horse 1.0",
    "description": "阿里视频模型，支持多参生成",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 3,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "kling-v3-omni",
    "label": "Kling O3",
    "description": "视频编辑模型、参考一致性、音画同出、多镜头",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "low",
        "label": "标准"
      },
      {
        "value": "high",
        "label": "高品质"
      }
    ],
    "defaultQuality": "low",
    "duration": {
      "min": 3,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "kling-v3-turbo",
    "label": "Kling 3.0 Turbo",
    "description": "视频生成模型，高质感、支持多镜头",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "std",
        "label": "720P"
      },
      {
        "value": "pro",
        "label": "1080P"
      }
    ],
    "defaultQuality": "std",
    "duration": {
      "min": 3,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "kling-video-o3",
    "label": "Kling 3.0",
    "description": "视频生成模型，高质感、支持多镜头",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "low",
        "label": "标准"
      },
      {
        "value": "high",
        "label": "高品质"
      },
      {
        "value": "4k",
        "label": "4K"
      }
    ],
    "defaultQuality": "low",
    "duration": {
      "min": 5,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "wanx2.7-video",
    "label": "Wan 2.7",
    "description": "全能参考，支持修改视频画面、剧情、环境",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 2,
      "max": 10,
      "values": [],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "kling-video-o1",
    "label": "Kling O1",
    "description": "可灵一代编辑模型、支持多模态输入",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "low",
        "label": "标准"
      },
      {
        "value": "high",
        "label": "高品质"
      }
    ],
    "defaultQuality": "low",
    "duration": {
      "min": 5,
      "max": 10,
      "values": [
        5,
        10
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "wanxiang-v2-6",
    "label": "Wan 2.6",
    "description": "音画同步，支持多机位镜头",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 5,
      "max": 10,
      "values": [
        5,
        10
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "MiniMax-Hailuo-2.3-Fast",
    "label": "Hailuo 2.3 Fast",
    "description": "善于表达动作、表情、镜头，更快速",
    "vip": false,
    "requiresReference": true,
    "qualities": [
      {
        "value": "768p",
        "label": "768P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 6,
      "max": 10,
      "values": [
        6,
        10
      ],
      "default": 6,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "MiniMax-Hailuo-2.3",
    "label": "Hailuo 2.3",
    "description": "善于表达动作、表情、镜头，更高质感",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "768p",
        "label": "768P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 6,
      "max": 10,
      "values": [
        6,
        10
      ],
      "default": 6,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "kling-v2-6",
    "label": "Kling 2.6",
    "description": "视频生成模型、直出音画同步",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "low",
        "label": "标准"
      },
      {
        "value": "high",
        "label": "高品质模式"
      }
    ],
    "defaultQuality": "high",
    "duration": {
      "min": 5,
      "max": 10,
      "values": [
        5,
        10
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "kling-v3-motion-control",
    "label": "Kling3.0 动作迁移",
    "description": "动作控制模型，需输入1张图片、1条视频",
    "vip": true,
    "requiresReference": true,
    "qualities": [
      {
        "value": "low",
        "label": "标准"
      },
      {
        "value": "high",
        "label": "高品质模式"
      }
    ],
    "defaultQuality": "low",
    "duration": {
      "min": 4,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": true
    },
    "pricingRule": ""
  },
  {
    "value": "midjourney-video",
    "label": "Style Video",
    "description": "图生视频效果稳定，画面表现力强",
    "vip": true,
    "requiresReference": true,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 5,
      "max": 5,
      "values": [
        5
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "MiniMax-Hailuo-o2",
    "label": "Hailuo 02",
    "description": "画质稳定，适合打造运动特效场景",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "512p",
        "label": "512P"
      },
      {
        "value": "768p",
        "label": "768P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 6,
      "max": 10,
      "values": [
        6,
        10
      ],
      "default": 6,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "viduq2",
    "label": "Vidu Q2",
    "description": "多图主体参考，精确控制效果佳",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "540p",
        "label": "540P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 1,
      "max": 8,
      "values": [],
      "default": 8,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "viduq2-pro",
    "label": "Vidu Q2 Pro",
    "description": "Vidu Q2 Pro",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 1,
      "max": 8,
      "values": [],
      "default": 8,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "viduq2-turbo",
    "label": "Vidu Q2 Turbo",
    "description": "Vidu Q2 Turbo",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 1,
      "max": 8,
      "values": [],
      "default": 8,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "viduq3-pro",
    "label": "Vidu Q3 Pro",
    "description": "支持主体参考，精确控制效果佳",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "540p",
        "label": "540P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 1,
      "max": 16,
      "values": [],
      "default": 8,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "omnihuman-1.5",
    "label": "OmniHuman 1.5",
    "description": "多模态数字人视频生成",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "auto",
        "label": "自适应"
      }
    ],
    "defaultQuality": "auto",
    "duration": {
      "min": 4,
      "max": 15,
      "values": [],
      "default": 5,
      "fromMedia": true
    },
    "pricingRule": ""
  },
  {
    "value": "kling-v2-5-turbo-pro",
    "label": "Kling 2.5",
    "description": "速度快、效果稳定、性价比高",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "low",
        "label": "标准"
      },
      {
        "value": "high",
        "label": "高品质"
      }
    ],
    "defaultQuality": "high",
    "duration": {
      "min": 5,
      "max": 10,
      "values": [
        5,
        10
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "wanxiang-plus",
    "label": "Wan 2.2",
    "description": "支持特效、玩法千变万化",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 5,
      "max": 5,
      "values": [
        5
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "wanxiang-preview",
    "label": "Wan 2.5",
    "description": "支持特效、直出音画同步",
    "vip": false,
    "requiresReference": false,
    "qualities": [
      {
        "value": "480p",
        "label": "480P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 5,
      "max": 10,
      "values": [
        5,
        10
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "pixverse-v5.5",
    "label": "Pixverse V5.5",
    "description": "支持特效、玩法丰富",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "540p",
        "label": "540P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "720p",
    "duration": {
      "min": 5,
      "max": 10,
      "values": [
        5,
        8,
        10
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  },
  {
    "value": "pixverse-v5",
    "label": "Pixverse V5",
    "description": "支持特效、玩法丰富",
    "vip": true,
    "requiresReference": false,
    "qualities": [
      {
        "value": "540p",
        "label": "540P"
      },
      {
        "value": "720p",
        "label": "720P"
      },
      {
        "value": "1080p",
        "label": "1080P"
      }
    ],
    "defaultQuality": "1080p",
    "duration": {
      "min": 5,
      "max": 8,
      "values": [
        5,
        8
      ],
      "default": 5,
      "fromMedia": false
    },
    "pricingRule": ""
  }
];

export function getVideoModelOption(model: string) {
  return libtvVideoModels.find(option => option.value === model);
}

export function getVideoModelDurationError(model: string, seconds: number): string | null {
  const option = getVideoModelOption(model);
  if (!option) return "请选择有效的视频模型。";
  if (option.duration.fromMedia) return `${option.label} 的输出时长由参考素材决定，不支持指定固定片段时长。`;
  const { min, max, values } = option.duration;
  if (!Number.isInteger(seconds) || seconds < min || seconds > max || values.length > 0 && !values.includes(seconds)) {
    return `${option.label} 当前支持 ${values.length ? values.join(" / ") : `${min}–${max}`} 秒；请调整时长，或在视频设置中选择支持本段时长的模型。`;
  }
  return null;
}

export function getVideoModelSettingOptions(model: string, key: string) {
  const option = getVideoModelOption(model);
  if (!option) return undefined;
  if (key === "quality") return option.qualities;
  if (key === "duration" && !option.duration.fromMedia) {
    const seconds = option.duration.values.length ? option.duration.values : Array.from({ length: option.duration.max - option.duration.min + 1 }, (_, index) => index + option.duration.min);
    return seconds.map(value => ({ value: `${value}s`, label: `${value}s` }));
  }
  return undefined;
}

/** Choosing a new model uses its supported quality without changing a valid duration. */
export function adaptVideoModelSettings(model: string, settings: { quality: string; duration: string }) {
  const option = getVideoModelOption(model);
  if (!option) return { model };
  const quality = option.qualities.some(item => item.value === settings.quality) ? settings.quality : option.defaultQuality;
  const requested = parseInt(settings.duration, 10);
  const duration = option.duration.values.length
    ? option.duration.values.includes(requested) ? requested : option.duration.default
    : Math.min(option.duration.max, Math.max(option.duration.min, requested || option.duration.default));
  return { model, quality, duration: `${duration}s` };
}

export function adaptVideoModelSelection(model: string, settings: { quality: string; duration: string }, preserveTotalDuration = false) {
  const adapted = adaptVideoModelSettings(model, settings);
  return preserveTotalDuration ? { ...adapted, duration: settings.duration } : adapted;
}

