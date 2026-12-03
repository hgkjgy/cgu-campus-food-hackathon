import { spawn } from "node:child_process";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import process from "node:process";
import { afterEach, describe, expect, it } from "vitest";
import { repoRoot } from "../repo-checks/tracked-files";
import { countMergedPrs } from "./merged-prs.mjs";

const merged = (baseRef = "main") => ({ merged_at: "2026-12-03T00:00:00Z", base: { ref: baseRef } });

describe("countMergedPrs", () => {
  it("已合併且 base 是 main 算 1", () => {
    expect(countMergedPrs([merged()], "main")).toBe(1);
  });

  it("未合併不算", () => {
    expect(countMergedPrs([{ merged_at: null, base: { ref: "main" } }], "main")).toBe(0);
    expect(countMergedPrs([{ base: { ref: "main" } }], "main")).toBe(0);
  });

  it("base 是別的分支不算", () => {
    expect(countMergedPrs([merged("feat/a")], "main")).toBe(0);
  });

  it("不是陣列回 0", () => {
    expect(countMergedPrs([], "main")).toBe(0);
    expect(countMergedPrs(null, "main")).toBe(0);
    expect(countMergedPrs("main", "main")).toBe(0);
    expect(countMergedPrs({ length: 1 }, "main")).toBe(0);
    expect(countMergedPrs(undefined, "main")).toBe(0);
  });

  it("混了形狀不對的元素時只算合格的", () => {
    const pulls = [null, merged(), {}, { merged_at: "x" }, { merged_at: "x", base: null }, "text", merged("other"), merged()];
    expect(countMergedPrs(pulls, "main")).toBe(2);
  });
});

describe("pr-only 入口", { timeout: 30000 }, () => {
  const entry = join(repoRoot, "tools", "ci", "pr-only.mjs");
  const servers: Server[] = [];

  async function closeServers() {
    await Promise.all(
      servers.splice(0).map(
        (server) =>
          new Promise<void>((resolve) => {
            server.closeAllConnections();
            server.close(() => resolve());
          }),
      ),
    );
  }

  afterEach(closeServers);

  type Reply = { status: number; body: string };
  type Seen = { url: string | undefined; headers: IncomingMessage["headers"] };

  // 每次請求依序取下一個回覆；用完後重複最後一個
  async function serve(replies: Reply[]): Promise<{ url: string; seen: Seen[] }> {
    const seen: Seen[] = [];
    const server = createServer((request, response) => {
      const reply = replies[Math.min(seen.length, replies.length - 1)] ?? { status: 500, body: "" };
      seen.push({ url: request.url, headers: request.headers });
      response.writeHead(reply.status, { "content-type": "application/json" });
      response.end(reply.body);
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    return { url: `http://127.0.0.1:${port}`, seen };
  }

  function run(extraEnv: Record<string, string>, omit: string[] = []) {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "test",
      GITHUB_REPOSITORY: "owner/repo",
      GITHUB_SHA: "abc123",
      GITHUB_TOKEN: "token-value",
      PR_ONLY_RETRY_MS: "1",
      ...extraEnv,
    };
    for (const key of omit) delete env[key];
    return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
      const child = spawn(process.execPath, [entry], { cwd: repoRoot, env, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8").on("data", (text: string) => (stdout += text));
      child.stderr.setEncoding("utf8").on("data", (text: string) => (stderr += text));
      child.once("error", reject);
      child.once("close", (code) => resolve({ code, stdout, stderr }));
    });
  }

  const json = (value: unknown): Reply => ({ status: 200, body: JSON.stringify(value) });

  it("回已合併的 PR 離開碼 0，並用正確的路徑與標頭查詢", async () => {
    const { url, seen } = await serve([json([merged()])]);
    const result = await run({ GITHUB_API_URL: url });
    expect(result.code).toBe(0);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe("/repos/owner/repo/commits/abc123/pulls");
    expect(seen[0]?.headers.accept).toBe("application/vnd.github+json");
    expect(seen[0]?.headers.authorization).toBe("Bearer token-value");
  });

  it("回空陣列離開碼 1，查了 6 次，印出錯誤", async () => {
    const { url, seen } = await serve([json([])]);
    const result = await run({ GITHUB_API_URL: url });
    expect(result.code).toBe(1);
    expect(seen).toHaveLength(6);
    expect(result.stdout).toContain("::error::這個 commit 是直接推上 main");
  });

  it("只回未合併的 PR 離開碼 1", async () => {
    const { url } = await serve([json([{ merged_at: null, base: { ref: "main" } }])]);
    expect((await run({ GITHUB_API_URL: url })).code).toBe(1);
  });

  it("回 500 離開碼 1，即使內容像已合併的 PR", async () => {
    const { url, seen } = await serve([{ status: 500, body: JSON.stringify([merged()]) }]);
    const result = await run({ GITHUB_API_URL: url });
    expect(result.code).toBe(1);
    expect(seen).toHaveLength(6);
  });

  it("回不是 JSON 的內容離開碼 1", async () => {
    const { url } = await serve([{ status: 200, body: "not json" }]);
    expect((await run({ GITHUB_API_URL: url })).code).toBe(1);
  });

  it("連不上伺服器離開碼 1", async () => {
    const { url } = await serve([json([merged()])]);
    await closeServers();
    expect((await run({ GITHUB_API_URL: url })).code).toBe(1);
  });

  it("沒給 GITHUB_SHA 或 GITHUB_REPOSITORY 離開碼 1", async () => {
    const { url, seen } = await serve([json([merged()])]);
    expect((await run({ GITHUB_API_URL: url }, ["GITHUB_SHA"])).code).toBe(1);
    expect((await run({ GITHUB_API_URL: url }, ["GITHUB_REPOSITORY"])).code).toBe(1);
    expect(seen).toHaveLength(0);
  });

  it("第一次回空陣列、第二次回已合併，離開碼 0", async () => {
    const { url, seen } = await serve([json([]), json([merged()])]);
    const result = await run({ GITHUB_API_URL: url });
    expect(result.code).toBe(0);
    expect(seen).toHaveLength(2);
  });

  it("前 4 次回空陣列、第 5 次回已合併，離開碼 0，查到就停", async () => {
    const empty = json([]);
    const { url, seen } = await serve([empty, empty, empty, empty, json([merged()])]);
    const result = await run({ GITHUB_API_URL: url });
    expect(result.code).toBe(0);
    expect(seen).toHaveLength(5);
  });
});
