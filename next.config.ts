import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "mammoth", "unpdf"],
  devIndicators: false,
  turbopack: { root: __dirname },
};
export default config;
