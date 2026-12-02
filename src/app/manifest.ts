import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "内部工作台",
    short_name: "内部工作台",
    description: "用于商品套图、主图精修、局部改图和多语言电商视觉生成的 AI 工作台。",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f8fa",
    theme_color: "#000000",
    lang: "zh-CN",
    icons: [
      {
        src: "/brand/internal-workbench-mark.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      { src: "/brand/internal-workbench-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/internal-workbench-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
