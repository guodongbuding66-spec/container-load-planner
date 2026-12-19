import type { NextConfig } from "next";

const isCloudflarePages = process.env.CF_PAGES === "1";
const constrainedLocalBuild = process.env.CARGOFIT_CONSTRAINED_BUILD === "1";

const nextConfig: NextConfig = {
  ...(isCloudflarePages ? { output: "export" as const, experimental: constrainedLocalBuild ? { cpus: 2, webpackMemoryOptimizations: true } : { cpus: 4 } } : {}),
};

export default nextConfig;

