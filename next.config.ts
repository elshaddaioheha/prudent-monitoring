import type { NextConfig } from "next";

// Cache Components is left off on purpose: every page is private, per-user data.
const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
