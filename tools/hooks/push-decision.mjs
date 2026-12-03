// git 給 pre-push 的標準輸入，每行格式：<local ref> <local sha> <remote ref> <remote sha>
const zeroSha = /^(?:0{40}|0{64})$/;

function parseLines(stdinText) {
  return stdinText
    .split("\n")
    .map((text) => text.replace(/\r$/, "").replace(/^[ \t]+/, ""))
    .filter((text) => text !== "")
    .map((text) => {
      // 欄位只用 ASCII 空白與 tab 分隔；ref 名稱裡的 Unicode 空白不能被當成分隔
      const [localRef = "", localSha = "", remoteRef = "", remoteSha = ""] = text.split(/[ \t]+/);
      return { localRef, localSha, remoteRef, remoteSha };
    });
}

// "block"：推到 main（含刪除）；"skip"：只有 tag 或刪除分支；"check"：要跑完整檢查
export function decidePush(stdinText) {
  const pushes = parseLines(stdinText);
  if (pushes.some((push) => push.remoteRef === "refs/heads/main")) return "block";
  const needsCheck = pushes.some((push) => !push.remoteRef.startsWith("refs/tags/") && !zeroSha.test(push.localSha));
  return needsCheck ? "check" : "skip";
}
