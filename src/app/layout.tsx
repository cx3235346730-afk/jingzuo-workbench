import type { Metadata, Viewport } from "next";
import { initialThemeScript } from "@/lib/theme-preference";
import { VideoModelAccessProvider } from "@/components/video-model-access-provider";
import "./globals.css";
import "./studio.css";
import "./cinematic-system.css";
import "./workspace-refinement.css";
import "./studio-design-system.css";
import "./workbench-visual-theme.css";

export const metadata: Metadata = {
  title: {
    default: "内部工作台 · 跨境电商视觉创作",
    template: "%s · 内部工作台",
  },
  description: "上传真实产品图片，规划并生成主图、场景图、卖点图、多语言详情页与商品短视频。",
  applicationName: "内部工作台",
  icons: {
    icon: { url: "/brand/internal-workbench-mark.svg", type: "image/svg+xml", sizes: "any" },
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark light",
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className="dark h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script id="initial-color-scheme" dangerouslySetInnerHTML={{ __html: initialThemeScript }} />
      </head>
      <body className="min-h-full flex flex-col"><VideoModelAccessProvider>{children}</VideoModelAccessProvider></body>
    </html>
  );
}
