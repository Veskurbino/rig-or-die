import type { NextConfig } from "next";

const pages = process.env.PAGES_EXPORT === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "/rig-or-die";

const nextConfig: NextConfig = pages
  ? {
      output: "export",
      basePath,
      assetPrefix: basePath,
      trailingSlash: true,
      images: { unoptimized: true },
    }
  : {
      serverExternalPackages: ["@electric-sql/pglite", "pg"],
    };

export default nextConfig;
