import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["pptxgenjs", "bcryptjs", "@prisma/client", "docx", "pdf-lib", "jszip"],
  devIndicators: false,
  // Requests from 127.0.0.1 are the local app, not a foreign site.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
