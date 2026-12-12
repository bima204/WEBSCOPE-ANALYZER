import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright", "playwright-core"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
