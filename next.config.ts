import type { NextConfig } from "next";

// Static export: the whole site is plain HTML/JS/CSS in out/ — any static host works (Cloudflare Pages,
// Alibaba OSS, Tencent COS, Netlify, Nginx). Media come from NEXT_PUBLIC_ASSET_BASE_URL, never from the repo.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
