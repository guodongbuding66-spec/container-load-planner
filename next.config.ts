import type { NextConfig } from "next";

const isCloudflarePages = process.env.CF_PAGES === "1";
const constrainedLocalBuild = process.env.CARGOFIT_CONSTRAINED_BUILD === "1";

const nextConfig: NextConfig = {
  ...(isCloudflarePages ? {
    output: "export" as const,
    experimental: {
      // The workbench's global styles are imported in cascade order by
      // the root layout. Keep them together instead of blocking the first
      // inline file picker on seven independent stylesheet requests.
      // Pages also runs next typegen, which does not accept webpack-only flags.
      ...(process.env.CARGOFIT_PAGES_WEBPACK === "1" ? { cssChunking: false as const } : {}),
      ...(constrainedLocalBuild ? { cpus: 2, webpackMemoryOptimizations: true } : { cpus: 4 }),
    },
    webpack(config, { dev, isServer }) {
      // Use the exact dictionary compiled from this build's sources only.
      if (process.env.CARGOFIT_LANGUAGES) {
        for (const [locale, path] of Object.entries(JSON.parse(process.env.CARGOFIT_LANGUAGES))) {
          config.resolve.alias["./ui-supplement/" + locale + ".ts$"] = path;
        }
      }
      // Keep the framework and lazy boundaries. Avoid tiny initial splits,
      // and cache the paired barcode tables and encoder together.
      const split = config.optimization?.splitChunks;
      if (!dev && !isServer && split && typeof split === "object") {
        config.resolve.alias["./barcode-provider$"] = require.resolve("./lib/packing/barcode-browser.ts");
        config.module.rules.push({
          test: /[\\/]node_modules[\\/]@bwip-js[\\/]generic[\\/]dist[\\/]bwipp\.mjs$/,
          loader: require.resolve("./scripts/barcode-lookup-loader.cjs"),
        });
        split.minSize = 110_000;
        split.cacheGroups.markEncoders = {
          test: /[\\/]node_modules[\\/]@bwip-js[\\/]/,
          chunks: "all",
          name: "mark-encoders",
          priority: 35,
          enforce: true,
        };
        split.maxInitialRequests = 4;
      }
      return config;
    },
  } : {}),
};

export default nextConfig;

