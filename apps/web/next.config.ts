import type { NextConfig } from "next";

if (!/^wss?:\/\//.test(process.env.NEXT_PUBLIC_SYNC_URL ?? "")) {
  throw new Error("NEXT_PUBLIC_SYNC_URL must be a ws:// or wss:// URL");
}

const nextConfig: NextConfig = {
  transpilePackages: ["@side-dot/shared", "@side-dot/db", "@essenti/ui"],
};

export default nextConfig;
