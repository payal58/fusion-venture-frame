import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Avoid bundling pdf-parse/pdfjs into the server bundle; required for Vercel serverless.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
};

export default nextConfig;
