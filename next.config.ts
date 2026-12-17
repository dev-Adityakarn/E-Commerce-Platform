import type { NextConfig } from "next";

const imgBase = (process.env.IMAGE_BASE_URL || "").trim().replace(/\/+$/, "");

const nextConfig: NextConfig = {
  skipTrailingSlashRedirect: true,
  serverExternalPackages: ["sharp", "nodemailer", "bcryptjs", "@aws-sdk/client-s3"],
  images: {
    unoptimized: true,
  },
  experimental: {
    inlineCss: true,
  },
  async headers() {
    if (!imgBase) return [];
    const preconnectHeader = [
      {
        key: "Link",
        value: `<${imgBase}>; rel=preconnect`,
      },
    ];
    return [
      {
        source: "/",
        headers: preconnectHeader,
      },
      {
        source: "/products/:path*",
        headers: preconnectHeader,
      },
    ];
  },
};

export default nextConfig;
