import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async redirects() {
    return [{ source: "/admin", destination: "/admin/applications", permanent: false }];
  },
  // 保留 PGlite 的 Node 模組解析，首次從伺服器元件開資料庫時也能讀取 WASM 資源。
  serverExternalPackages: ["@electric-sql/pglite"],
  // AGENTS.md 是團隊共用的規則檔，不讓 next dev 自動改寫它
  agentRules: false,
};

export default nextConfig;
