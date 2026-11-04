import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@side-dot/shared", "@side-dot/db"],
};

export default nextConfig;
