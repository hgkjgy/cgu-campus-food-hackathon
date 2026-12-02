import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";

// 啟動已建置的應用，抓首頁，確認回 200 且內容正確。不論成功失敗都會關掉子行程。
const root = fileURLToPath(new URL("..", import.meta.url));
const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
const expectedText = "校園餐車平台";
const pollMs = 500;
const timeoutMs = 60000;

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
function startServer(port) {
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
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

async function main() {
  if (!existsSync(join(root, ".next"))) {
    write("找不到 .next：請先執行 npm run build，再執行這個驗證。");
    return 1;
  }
  const port = await findFreePort();
  const url = `http://127.0.0.1:${port}/`;
  const server = startServer(port);
  try {
    const problem = await waitForHome(server, url);
    if (problem === null) {
      write(`啟動驗證通過：${url} 回 200，內容含「${expectedText}」。`);
      return 0;
    }
    write(`啟動驗證失敗：${problem}`);
    write(`伺服器輸出：\n${server.output}`);
    return 1;
  } finally {
    await stopServer(server);
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  write(`啟動驗證失敗：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
