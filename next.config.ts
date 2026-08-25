import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Pin the workspace root: a stray lockfile in the home directory otherwise
  // makes Turbopack infer C:\Users\<user> as the project root.
  turbopack: { root: path.resolve(process.cwd()) },
  // Static export: the demo laptop has no backend and no internet.
  // `npm run build` emits ./out, servable from any static host or `npx serve out`.
  output: "export",
  images: { unoptimized: true },
  reactStrictMode: true,
  // Relative asset paths so ./out also works when served from a subdirectory.
  trailingSlash: true,
};

export default nextConfig;
