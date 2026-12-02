import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  allowedDevOrigins: ["127.0.0.1", "localhost", "192.0.2.*"],
  compress: true,
  poweredByHeader: false,
  webpack(config, { dev }) {
    // exFAT on Windows reports EISDIR (instead of EINVAL) when webpack's
    // filesystem cache probes regular files with readlink. Disable that cache
    // on Windows so dev/build remain reliable on the portable drive.
    if (process.platform === "win32") config.cache = false;
    if (dev) {
      const existingIgnored = config.watchOptions?.ignored;
      const runtimeWatchGlobs = [
        path.resolve(process.cwd(), "data", "**", "*"),
        path.resolve(process.cwd(), "public", "generated-images", "**", "*"),
        path.resolve(process.cwd(), "public", "workspace-assets", "**", "*"),
      ].map((runtimePath) => runtimePath.replaceAll("\\", "/"));
      const runtimeWatchPattern = String.raw`[\\/]data[\\/]|[\\/]public[\\/](?:generated-images|workspace-assets)[\\/]`;
      const ignored = existingIgnored instanceof RegExp
        ? new RegExp(`(?:${existingIgnored.source})|(?:${runtimeWatchPattern})`, existingIgnored.flags)
        : [
            ...(Array.isArray(existingIgnored) ? existingIgnored : typeof existingIgnored === "string" ? [existingIgnored] : []),
            ...runtimeWatchGlobs,
          ];
      config.watchOptions = {
        ...config.watchOptions,
        // These folders contain task state and generated assets, not source
        // code. Their frequent writes must never cause Next dev to broadcast
        // a Fast Refresh/full reload to every open task window.
        ignored,
      };
    }
    config.resolve.alias = {
      ...config.resolve.alias,
      "lucide-react$": path.resolve(process.cwd(), "node_modules/lucide-react/dist/esm/lucide-react.js"),
    };
    return config;
  },
  async rewrites() {
    const destinations = [
      { ext: "mp4|webm|mov", file: "sample.mp4" },
      { ext: "png|jpe?g|webp|avif|gif|svg", file: "sample.png" },
    ];
    return { fallback: destinations.flatMap(({ ext, file }) =>
      ["qingyehui", "portfolio/cases", "portfolio/sources", "videos", "images"].map((prefix) => ({
        source: "/" + prefix + "/:asset(.*\\.(?:" + ext + "))",
        destination: "/demo/" + file,
      }))
    ) };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/workspace-assets/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/generated-images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/qingyehui/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
