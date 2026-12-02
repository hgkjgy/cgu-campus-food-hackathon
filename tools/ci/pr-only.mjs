import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { countMergedPrs } from "./merged-prs.mjs";

// commit 與 PR 的關聯可能比 push 事件晚建立，查不到時重試。PR_ONLY_RETRY_MS 只給測試縮短等待時間。
const maxAttempts = 3;
const retryOverride = Number.parseInt(process.env.PR_ONLY_RETRY_MS ?? "", 10);
const retryMs = Number.isNaN(retryOverride) || retryOverride < 0 ? 10000 : retryOverride;

const apiUrl = process.env.GITHUB_API_URL || "https://api.github.com";
const repository = process.env.GITHUB_REPOSITORY;
const sha = process.env.GITHUB_SHA;
const token = process.env.GITHUB_TOKEN;

// 查詢失敗、狀態碼不是 200、JSON 解析失敗，一律當作 0 筆
async function countForCommit() {
  try {
    const headers = { Accept: "application/vnd.github+json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await globalThis.fetch(`${apiUrl}/repos/${repository}/commits/${sha}/pulls`, {
      headers,
      signal: globalThis.AbortSignal.timeout(30000),
    });
    if (response.status !== 200) return 0;
    return countMergedPrs(JSON.parse(await response.text()), "main");
  } catch {
    return 0;
  }
}

async function main() {
  if (!repository || !sha) {
    process.stdout.write("::error::缺少 GITHUB_REPOSITORY 或 GITHUB_SHA，無法確認這個 commit 來自已合併的 Pull Request。\n");
    return 1;
  }
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if ((await countForCommit()) > 0) return 0;
    if (attempt < maxAttempts) await sleep(retryMs);
  }
  process.stdout.write(
    "::error::這個 commit 是直接推上 main，沒有對應的已合併 Pull Request。請改走 Pull Request：從功能分支開 PR 再合併。\n",
  );
  return 1;
}

process.exitCode = await main();
