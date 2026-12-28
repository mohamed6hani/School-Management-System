import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Trace only this package into the production image.
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["@prisma/client", ".prisma/client"],
  experimental: {
    // Current actions submit text fields only; keep a deliberate ceiling so a
    // malformed request cannot make the server buffer Next's larger default.
    serverActions: { bodySizeLimit: "256kb" },
  },
};

export default nextConfig;
