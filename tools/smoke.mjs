import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";

// 啟動已建置的應用，驗證首頁、公開頁、受保護頁面的登入導向、校方路由與資料庫健康狀態。不論成功失敗都會關掉子行程。
const root = fileURLToPath(new URL("..", import.meta.url));
const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
const expectedText = "校園餐車平台";
const pollMs = 500;
const timeoutMs = 60000;
// 只給這次啟動的暫存資料庫用的範例帳號密碼，每次執行都重新產生
const seedPassword = randomBytes(24).toString("base64url");

function write(text) {
  process.stdout.write(`${text}\n`);
}

// 監聽埠 0 取得系統分配的空埠，再關掉
function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

async function fetchHome(url) {
  const response = await globalThis.fetch(url, { signal: globalThis.AbortSignal.timeout(5000) });
  return { status: response.status, body: await response.text() };
}

// 直接用 node 執行 next，不經過 shell 或 npx：Windows 上才關得掉子行程
function startServer(port, databaseDir) {
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", DATABASE_URL: databaseDir, SEED_ACCOUNT_PASSWORD: seedPassword },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const server = { child, output: "", ended: false, endReason: "" };
  const collect = (chunk) => {
    server.output += chunk;
  };
  child.stdout.setEncoding("utf8").on("data", collect);
  child.stderr.setEncoding("utf8").on("data", collect);
  server.done = new Promise((resolve) => {
    child.once("exit", (code, signal) => {
      server.ended = true;
      server.endReason = `離開碼 ${code ?? "無"}，訊號 ${signal ?? "無"}`;
      resolve();
    });
    child.once("error", (error) => {
      server.ended = true;
      server.endReason = `無法啟動：${error.message}`;
      resolve();
    });
  });
  return server;
}

async function stopServer(server) {
  if (!server.ended) {
    server.child.kill();
    await Promise.race([server.done, sleep(5000, undefined, { ref: false })]);
  }
  if (!server.ended) {
    server.child.kill("SIGKILL");
    await Promise.race([server.done, sleep(2000, undefined, { ref: false })]);
  }
  // 就算子行程沒關掉，也不讓它的輸出管線擋住這支腳本結束
  server.child.stdout?.destroy();
  server.child.stderr?.destroy();
  server.child.unref();
}

// 回傳 null 代表通過，否則回傳失敗原因
async function waitForHome(server, url) {
  const deadline = Date.now() + timeoutMs;
  let lastProblem;
  while (true) {
    if (server.ended) return `伺服器在回應首頁前就結束了（${server.endReason}）`;
    try {
      const { status, body } = await fetchHome(url);
      if (status !== 200) {
        lastProblem = `狀態碼是 ${status}，不是 200`;
      } else if (!body.includes(expectedText)) {
        lastProblem = `首頁內容不含「${expectedText}」`;
      } else if (server.ended) {
        return `回應來自別的服務：本次啟動的伺服器已經結束（${server.endReason}）`;
      } else {
        return null;
      }
    } catch (error) {
      lastProblem = `連線失敗：${error instanceof Error ? error.message : String(error)}`;
    }
    if (Date.now() >= deadline) return `逾時：${timeoutMs / 1000} 秒內首頁沒有通過。最後一次：${lastProblem}`;
    await sleep(pollMs);
  }
}

// 回傳 null 代表通過，否則回傳失敗原因
async function checkHealth(url) {
  try {
    const response = await globalThis.fetch(url, { signal: globalThis.AbortSignal.timeout(30000) });
    const text = await response.text();
    if (response.status !== 200) return `/api/health 狀態碼是 ${response.status}，不是 200：${text}`;
    const status = JSON.parse(text)?.data?.status;
    if (status !== "ok") return `/api/health 的 data.status 是 ${JSON.stringify(status)}，不是 "ok"：${text}`;
    return null;
  } catch (error) {
    return `/api/health 連線或解析失敗：${error instanceof Error ? error.message : String(error)}`;
  }
}

function fetchPage(baseUrl, path, cookie) {
  return globalThis.fetch(new URL(path, baseUrl), {
    redirect: "manual", signal: globalThis.AbortSignal.timeout(10000), headers: cookie ? { cookie } : {},
  });
}

// 公開頁未登入要回 200；受保護頁面未登入要 307 導向對應的登入頁（比對 Location 的路徑與查詢字串）
async function checkAnonymousPages(baseUrl) {
  for (const path of ["/login", "/admin/login", "/login?role=student&returnTo=%2Fstudent%2Forders"]) {
    try {
      const response = await fetchPage(baseUrl, path);
      if (response.status !== 200) return `公開頁 ${path} 未登入時回傳 ${response.status}，預期為 200。`;
    } catch (error) {
      return `${path} 驗證失敗：${error instanceof Error ? error.message : String(error)}`;
    }
  }
  for (const [path, login] of [
    ["/login/intro", "/login"],
    ["/student/login", "/login?role=student"],
    ["/student/intro", "/login?role=student"],
    ["/login/intro?role=student&returnTo=%2Fstudent%2Forders", "/login?role=student&returnTo=%2Fstudent%2Forders"],
    ["/admin/applications", "/admin/login"],
    ["/admin/events", "/admin/login"],
    ["/admin/wishes", "/admin/login"],
    ["/vendor/dashboard", "/login"],
    ["/vendor/applications", "/login"],
    ["/vendor/products", "/login"],
    ["/vendor/orders", "/login"],
    ["/student/orders", "/login?role=student&returnTo=%2Fstudent%2Forders"],
    ["/student/orders/history", "/login?role=student&returnTo=%2Fstudent%2Forders%2Fhistory"],
    ["/student/wishes", "/login?role=student&returnTo=%2Fstudent%2Fwishes"],
    ["/student/calendar?date=2026-12-05", "/login?role=student&returnTo=%2Fstudent%2Fcalendar%3Fdate%3D2026-12-05"],
  ]) {
    try {
      const response = await fetchPage(baseUrl, path);
      if (response.status !== 307) return `受保護頁面 ${path} 未登入時回傳 ${response.status}，預期為 307。`;
      const location = response.headers.get("location");
      const target = location === null ? null : new URL(location, baseUrl);
      if (target === null || target.origin !== new URL(baseUrl).origin || target.pathname + target.search !== login) {
        return `受保護頁面 ${path} 未登入時導向 ${JSON.stringify(location)}，預期為 ${login}。`;
      }
    } catch (error) {
      return `${path} 驗證失敗：${error instanceof Error ? error.message : String(error)}`;
    }
  }
  return null;
}

// 以校方範例帳號登入，回傳 { cookie } 或 { problem }
async function loginAsAdmin(baseUrl) {
  try {
    const response = await globalThis.fetch(new URL("/api/auth/login", baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: new URL(baseUrl).origin },
      body: JSON.stringify({ user_id: "admin_001", password: seedPassword }),
      signal: globalThis.AbortSignal.timeout(30000),
    });
    if (response.status !== 200) return { problem: `校方登入回傳 ${response.status}，預期為 200：${await response.text()}` };
    const cookie = response.headers.getSetCookie().map((value) => value.split(";", 1)[0])
      .find((value) => value.startsWith("campusfood_session="));
    if (!cookie) return { problem: "校方登入成功但沒有設定 campusfood_session cookie。" };
    return { cookie };
  } catch (error) {
    return { problem: `校方登入失敗：${error instanceof Error ? error.message : String(error)}` };
  }
}

async function checkAdminPages(baseUrl) {
  const { cookie, problem } = await loginAsAdmin(baseUrl);
  if (problem) return problem;
  for (const [path, heading] of [
    ["/admin/applications", "進駐申請審核"],
    ["/admin/events", "場次排程"],
    ["/admin/wishes", "許願排行"],
  ]) {
    try {
      const response = await fetchPage(baseUrl, path, cookie);
      if (response.status !== 200) return `${path} 以校方登入後回傳 ${response.status}，預期為 200。`;
      if (!response.headers.get("content-type")?.startsWith("text/html")) return `${path} 沒有回傳 HTML。`;
      const markup = (await response.text())
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
      const headings = [...markup.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)]
        .map((match) => match[1].replace(/<[^>]+>/g, "").trim());
      if (!headings.includes(heading)) return `${path} 沒有渲染主標題「${heading}」。`;
    } catch (error) {
      return `${path} 驗證失敗：${error instanceof Error ? error.message : String(error)}`;
    }
  }
  return null;
}

// 等到 /api/health 有回應（不論狀態碼）。回傳 { problem, status, text }，problem 為 null 代表拿到回應
async function waitForHealthResponse(server, url) {
  const deadline = Date.now() + timeoutMs;
  let lastProblem;
  while (true) {
    if (server.ended) return { problem: `伺服器在回應 /api/health 前就結束了（${server.endReason}）` };
    try {
      const response = await globalThis.fetch(url, { signal: globalThis.AbortSignal.timeout(30000) });
      const text = await response.text();
      if (server.ended) return { problem: `回應來自別的服務：本次啟動的伺服器已經結束（${server.endReason}）` };
      return { problem: null, status: response.status, text };
    } catch (error) {
      lastProblem = `連線失敗：${error instanceof Error ? error.message : String(error)}`;
    }
    if (Date.now() >= deadline) return { problem: `逾時：${timeoutMs / 1000} 秒內 /api/health 沒有回應。最後一次：${lastProblem}` };
    await sleep(pollMs);
  }
}

// 回傳 null 代表通過，否則回傳失敗原因
function checkUnhealthy({ problem, status, text }) {
  if (problem !== null) return problem;
  if (status !== 500) return `資料庫開不起來時，/api/health 狀態碼是 ${status}，不是 500：${text}`;
  let code;
  try {
    code = JSON.parse(text)?.error?.code;
  } catch {
    return `資料庫開不起來時，/api/health 回的不是 JSON：${text}`;
  }
  if (code !== "INTERNAL_ERROR") return `資料庫開不起來時，error.code 是 ${JSON.stringify(code)}，不是 "INTERNAL_ERROR"：${text}`;
  return null;
}

// 啟動一次服務、執行檢查、關掉服務。回傳 null 代表通過，否則回傳失敗原因（附伺服器輸出）
async function runServer(databaseDir, check) {
  const port = await findFreePort();
  const server = startServer(port, databaseDir);
  try {
    const problem = await check(server, `http://127.0.0.1:${port}/`);
    return problem === null ? null : `${problem}\n伺服器輸出：\n${server.output}`;
  } finally {
    await stopServer(server);
  }
}

async function main() {
  if (!existsSync(join(root, ".next"))) {
    write("找不到 .next：請先執行 npm run build，再執行這個驗證。");
    return 1;
  }
  // 用暫存資料夾當資料庫，不和正在跑 npm run dev 的開發者搶 work/pglite
  const workDir = await mkdtemp(join(tmpdir(), "campusbus-smoke-"));
  try {
    const databaseDir = join(workDir, "pglite");
    // 第一次啟動：正常的資料庫，首頁與 /api/health 都要通過
    const problem = await runServer(databaseDir, async (server, url) => {
      return (await waitForHome(server, url)) ?? (await checkHealth(`${url}api/health`))
        ?? (await checkAnonymousPages(url)) ?? (await checkAdminPages(url));
    });
    if (problem !== null) {
      write(`啟動驗證失敗：${problem}`);
      return 1;
    }
    // 第二次啟動：DATABASE_URL 指到一般檔案底下的子資料夾，建立資料夾必定失敗，/api/health 要回 500
    const blockerFile = join(workDir, "一般檔案");
    await writeFile(blockerFile, "不是資料夾");
    const brokenProblem = await runServer(join(blockerFile, "pglite"), async (server, url) => {
      return checkUnhealthy(await waitForHealthResponse(server, `${url}api/health`));
    });
    if (brokenProblem !== null) {
      write(`啟動驗證失敗：${brokenProblem}`);
      return 1;
    }
    write(
      `啟動驗證通過：首頁回 200，內容含「${expectedText}」；/api/health 回 200，狀態為 ok；資料庫開不起來時 /api/health 回 500，error.code 為 INTERNAL_ERROR。`,
    );
    write("頁面保護驗證通過：公開頁未登入回 200；校方、廠商、學生的受保護頁面未登入時 307 導向對應的登入頁。");
    write("校方路由驗證通過：以校方帳號登入後，進駐申請審核、場次排程及許願排行均回 200 並渲染對應的主標題。");
    return 0;
  } finally {
    await rm(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  write(`啟動驗證失敗：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
