import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // AGENTS.md 是團隊共用的規則檔，不讓 next dev 自動改寫它
  agentRules: false,
};

export default nextConfig;
