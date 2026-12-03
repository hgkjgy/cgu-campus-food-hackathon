import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkCiNodeVersion,
  checkExactVersions,
  checkLockSync,
  checkLockfiles,
  checkNodeVersion,
  checkNpmrc,
  checkSinglePackage,
  checkVersionFamilies,
  checkWorkflowScripts,
} from "./versions";
import { listTrackedFiles, repoRoot } from "./tracked-files";

const json = (value: unknown) => JSON.stringify(value, null, 2);

function exactRules(section: string, version: string): string[] {
  return checkExactVersions(json({ [section]: { foo: version } })).map((violation) => violation.rule);
}

describe("相依版本必須是精確版本", () => {
  it.each(["^1.2.3", "~1.2.3", ">=1", "1.x", "*", "latest", "", "git+https://example.com/a/b.git", "file:../x", "npm:foo@1.0.0", "workspace:*", "1.2", "1.2.3 - 2.0.0", "<2.0.0"])(
    "「%s」被擋",
    (version) => {
      expect(exactRules("dependencies", version)).toEqual(["exact-version"]);
    },
  );

  it.each(["1.2.3", "1.2.3-rc.1", "16.0.0-beta.0", "1.2.3+build.5", "1.2.3-rc.1+build.5"])("「%s」不誤判", (version) => {
    expect(exactRules("dependencies", version)).toEqual([]);
  });

  it.each(["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"])("%s 的範圍也被擋", (section) => {
    expect(exactRules(section, "^1.2.3")).toEqual(["exact-version"]);
  });

  it("違規回報套件所在的行", () => {
    const [violation] = checkExactVersions(json({ dependencies: { a: "1.0.0", foo: "^1.2.3" } }));
    expect(violation?.file).toBe("package.json");
    expect(violation?.line).toBe(4);
    expect(violation?.message).toContain("foo");
  });

  it("沒有相依欄位不誤判", () => {
    expect(checkExactVersions("{}")).toEqual([]);
  });
});

describe(".npmrc 必須鎖定版本", () => {
  it("空內容報兩筆", () => {
    expect(checkNpmrc("").map((violation) => violation.rule)).toEqual(["npmrc", "npmrc"]);
  });

  it("被註解掉的不算", () => {
    expect(checkNpmrc("# engine-strict=true\nsave-exact=true\n")).toHaveLength(1);
    expect(checkNpmrc("engine-strict=true\n; save-exact=true\n")).toHaveLength(1);
  });

  it("值是 false 報一筆", () => {
    const violations = checkNpmrc("engine-strict=false\nsave-exact=true\n");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain("engine-strict");
  });

  it("缺哪一行報哪一筆", () => {
    const violations = checkNpmrc("engine-strict=true\n");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain("save-exact");
  });

  it("區段標頭之後的鍵不算", () => {
    expect(checkNpmrc("[x]\nengine-strict=true\nsave-exact=true\n")).toHaveLength(2);
  });

  it("區段標頭之前的鍵算", () => {
    expect(checkNpmrc("engine-strict=true\nsave-exact=true\n[x]\nfoo=bar\n")).toEqual([]);
  });

  it("等號兩邊有空白、CRLF 換行不誤判", () => {
    expect(checkNpmrc("engine-strict = true\nsave-exact=true\n")).toEqual([]);
    expect(checkNpmrc("engine-strict=true\r\nsave-exact=true\r\n")).toEqual([]);
  });
});

describe("Node 版本", () => {
  const pkg = (engines: unknown) => json({ engines });
  const good = { node: "24.x", npm: ">=11" };

  it("engines 與 .nvmrc 的主版本不同報一筆", () => {
    expect(checkNodeVersion(pkg(good), "22\n").map((violation) => violation.rule)).toEqual(["node-version"]);
  });

  it("v24.3.0 與 24 加換行不誤判", () => {
    expect(checkNodeVersion(pkg(good), "v24.3.0")).toEqual([]);
    expect(checkNodeVersion(pkg(good), "24\n")).toEqual([]);
    expect(checkNodeVersion(pkg(good), "  24  \n")).toEqual([]);
  });

  it("主版本只是開頭相同不算", () => {
    expect(checkNodeVersion(pkg({ node: "2.x", npm: ">=11" }), "24")).toHaveLength(1);
  });

  it("engines.node 不是 <主版本>.x 報一筆", () => {
    expect(checkNodeVersion(pkg({ node: ">=22.12.0", npm: ">=11" }), "22")).toHaveLength(1);
    expect(checkNodeVersion(pkg({ npm: ">=11" }), "24")).toHaveLength(1);
  });

  it("沒有 engines.npm 報一筆", () => {
    const violations = checkNodeVersion(pkg({ node: "24.x" }), "24");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain("npm");
  });
});

describe("lock 檔", () => {
  it.each(["yarn.lock", "frontend/pnpm-lock.yaml", "bun.lockb", "bun.lock", "npm-shrinkwrap.json"])("%s 被擋", (path) => {
    const violations = checkLockfiles(["package-lock.json", path]);
    expect(violations.map((violation) => violation.rule)).toEqual(["lockfile"]);
    expect(violations[0]?.file).toBe(path);
  });

  it("根目錄沒有 package-lock.json 報一筆，子目錄的不能代替", () => {
    expect(checkLockfiles(["package.json"])).toHaveLength(1);
    expect(checkLockfiles(["package.json", "backend/package-lock.json"])).toHaveLength(1);
  });

  it("只有根目錄的 package-lock.json 不誤判", () => {
    expect(checkLockfiles(["package.json", "package-lock.json", "app/page.tsx"])).toEqual([]);
  });
});

describe("只有根目錄一份 package.json", () => {
  it.each(["backend/package.json", "frontend/src/package.json", "backend/package-lock.json"])("%s 被擋", (path) => {
    const violations = checkSinglePackage(["package.json", "package-lock.json", path]);
    expect(violations.map((violation) => violation.rule)).toEqual(["single-package"]);
    expect(violations[0]?.file).toBe(path);
    expect(violations[0]?.message).toContain("npm install");
  });

  it("只有根目錄的兩個檔不誤判", () => {
    expect(checkSinglePackage(["package.json", "package-lock.json", "app/page.tsx"])).toEqual([]);
  });

  it("名稱只是結尾像 package.json 的檔不算", () => {
    expect(checkSinglePackage(["backend/my-package.json", "docs/package.json.md"])).toEqual([]);
  });
});

describe("lock 檔與 package.json 同步", () => {
  const pkg = {
    dependencies: { next: "16.4.6", react: "19.3.1" },
    devDependencies: { vitest: "5.1.2" },
    engines: { node: "24.x", npm: ">=11" },
  };
  const lockOf = (root: Record<string, unknown>, versions: Record<string, string>) => ({
    packages: {
      "": root,
      ...Object.fromEntries(Object.entries(versions).map(([name, version]) => [`node_modules/${name}`, { version }])),
    },
  });
  const versions = { next: "16.4.6", react: "19.3.1", vitest: "5.1.2" };
  const sync = (lock: unknown) => checkLockSync(json(pkg), json(lock)).map((violation) => violation.rule);

  it("兩邊一致不報", () => {
    expect(sync(lockOf(pkg, versions))).toEqual([]);
  });

  it("lock 根項目少一個套件報一筆", () => {
    expect(sync(lockOf({ ...pkg, dependencies: { next: "16.4.6" } }, versions))).toEqual(["lock-sync"]);
  });

  it("lock 根項目多一個套件報一筆", () => {
    expect(sync(lockOf({ ...pkg, devDependencies: { vitest: "5.1.2", extra: "1.0.0" } }, versions))).toEqual(["lock-sync"]);
  });

  it("根項目的版本字串不同報一筆", () => {
    expect(sync(lockOf({ ...pkg, dependencies: { next: "16.4.6", react: "^19.3.1" } }, versions))).toEqual(["lock-sync"]);
  });

  it("engines 不同報一筆", () => {
    expect(sync(lockOf({ ...pkg, engines: { node: "22.x", npm: ">=11" } }, versions))).toEqual(["lock-sync"]);
  });

  it("node_modules 裡的版本不同報一筆", () => {
    expect(sync(lockOf(pkg, { ...versions, react: "19.3.0" }))).toEqual(["lock-sync"]);
  });

  it("devDependencies 的套件在 node_modules 裡的版本不同報一筆", () => {
    expect(sync(lockOf(pkg, { ...versions, vitest: "5.1.3" }))).toEqual(["lock-sync"]);
  });

  it("node_modules 裡沒有這個套件報一筆", () => {
    expect(sync(lockOf(pkg, { next: "16.4.6", vitest: "5.1.2" }))).toEqual(["lock-sync"]);
  });

  it("lock 檔沒有根項目也不會當機", () => {
    expect(sync({ packages: {} }).length).toBeGreaterThan(0);
  });
});

describe("Next.js 與 React 版本家族", () => {
  const families = (dependencies: Record<string, string>) => checkVersionFamilies(json({ dependencies })).map((violation) => violation.rule);

  it("next 與 @next/ 外掛版本錯開報一筆", () => {
    expect(families({ next: "16.4.6", "@next/eslint-plugin-next": "16.5.0" })).toEqual(["version-family"]);
  });

  it("react 與 react-dom 版本錯開報一筆", () => {
    expect(families({ react: "19.3.1", "react-dom": "19.3.0" })).toEqual(["version-family"]);
  });

  it("都一致不報", () => {
    expect(families({ next: "16.4.6", "@next/eslint-plugin-next": "16.4.6", react: "19.3.1", "react-dom": "19.3.1" })).toEqual([]);
  });

  it("套件不存在不報；只有一邊也不報", () => {
    expect(families({ zod: "4.6.7" })).toEqual([]);
    expect(families({ react: "19.3.1" })).toEqual([]);
    expect(checkVersionFamilies("{}")).toEqual([]);
  });

  it("跨 dependencies 與 devDependencies 也比", () => {
    const content = json({ dependencies: { next: "16.4.6" }, devDependencies: { "@next/eslint-plugin-next": "16.5.0" } });
    expect(checkVersionFamilies(content)).toHaveLength(1);
  });

  it("名字只是開頭像 next 的套件不算", () => {
    expect(families({ next: "16.4.6", "nextra": "2.0.0", "@nextjs/foo": "1.0.0" })).toEqual([]);
  });
});

describe("CI 的 Node 版本", () => {
  it("寫死版本被擋，回報所在的行", () => {
    const violations = checkCiNodeVersion(".github/workflows/ci.yml", "steps:\n  - with:\n      node-version: 22\n");
    expect(violations.map((violation) => violation.rule)).toEqual(["ci-node-version"]);
    expect(violations[0]?.line).toBe(3);
  });

  it("只用 node-version-file 不誤判", () => {
    expect(checkCiNodeVersion(".github/workflows/ci.yml", "      node-version-file: .nvmrc\n")).toEqual([]);
  });

  const ciRules = (text: string) => checkCiNodeVersion(".github/workflows/ci.yml", text).map((violation) => violation.rule);

  it.each(['"node-version": 22', "'node-version': 22", '"node-version" : 22'])("鍵名帶引號的 %s 也被擋", (line) => {
    expect(ciRules(`      ${line}\n`)).toEqual(["ci-node-version"]);
  });

  it.each(["node-version-file: .nvmrc", "node-version-file: '.nvmrc'", 'node-version-file: ".nvmrc"', "node-version-file:   .nvmrc  ", '"node-version-file": ".nvmrc"'])(
    "node-version-file 指到 .nvmrc（%s）不誤判",
    (line) => {
      expect(ciRules(`      ${line}\n`)).toEqual([]);
    },
  );

  it.each([".node-version", "package.json", "'.nvmrc.bak'", "other/.nvmrc"])("node-version-file 指到 %s 被擋", (value) => {
    const violations = checkCiNodeVersion(".github/workflows/ci.yml", `      node-version-file: ${value}\n`);
    expect(violations.map((violation) => violation.rule)).toEqual(["ci-node-version"]);
    expect(violations[0]?.line).toBe(1);
  });

  it("用了 actions/setup-node 卻沒有 node-version-file 報一筆", () => {
    const text = "steps:\n  - uses: actions/setup-node@v6\n    with:\n      cache: npm\n";
    expect(ciRules(text)).toEqual(["ci-node-version"]);
  });

  it("用了 actions/setup-node 且有 node-version-file 不誤判", () => {
    const text = "steps:\n  - uses: actions/setup-node@v6\n    with:\n      node-version-file: .nvmrc\n";
    expect(ciRules(text)).toEqual([]);
  });

  it("沒用 setup-node 的 workflow 不報", () => {
    expect(ciRules("steps:\n  - run: echo hi\n")).toEqual([]);
  });

  it("被註解掉的 setup-node 不算", () => {
    expect(ciRules("steps:\n  # - uses: actions/setup-node@v6\n  - run: echo hi\n")).toEqual([]);
  });
});

describe("workflow 呼叫的腳本", () => {
  const scripts = (text: string, paths: string[]) =>
    checkWorkflowScripts(".github/workflows/ci.yml", text, paths).map((violation) => violation.rule);

  it("呼叫不存在的腳本報一筆，回報所在的行", () => {
    const violations = checkWorkflowScripts(".github/workflows/ci.yml", "steps:\n  - run: node tools/ci/gone.mjs\n", ["tools/smoke.mjs"]);
    expect(violations.map((violation) => violation.rule)).toEqual(["workflow-script"]);
    expect(violations[0]?.line).toBe(2);
    expect(violations[0]?.message).toContain("tools/ci/gone.mjs");
  });

  it("腳本存在不誤判", () => {
    expect(scripts("steps:\n  - run: node tools/smoke.mjs\n", ["tools/smoke.mjs"])).toEqual([]);
  });

  it("run 的是 npm 指令不報", () => {
    expect(scripts("steps:\n  - run: npm run check\n", [])).toEqual([]);
  });

  it("被註解掉的不算", () => {
    expect(scripts("steps:\n  # - run: node tools/ci/gone.mjs\n", [])).toEqual([]);
  });
});

describe("真正的 repo", () => {
  const files = listTrackedFiles();
  const paths = files.map((file) => file.path);
  const textOf = (path: string) => files.find((file) => file.path === path)?.content ?? "";
  const lockText = readFileSync(join(repoRoot, "package-lock.json"), "utf8");

  it("package.json 的版本都是精確版本，且 Next.js 與 React 家族一致", () => {
    expect(textOf("package.json")).not.toBe("");
    expect(checkExactVersions(textOf("package.json"))).toEqual([]);
    expect(checkVersionFamilies(textOf("package.json"))).toEqual([]);
  });

  it(".npmrc 鎖定版本", () => {
    expect(textOf(".npmrc")).not.toBe("");
    expect(checkNpmrc(textOf(".npmrc"))).toEqual([]);
  });

  it(".nvmrc 與 engines 的 Node 主版本一致", () => {
    expect(textOf(".nvmrc")).not.toBe("");
    expect(checkNodeVersion(textOf("package.json"), textOf(".nvmrc"))).toEqual([]);
  });

  it("只有根目錄的 package-lock.json，且與 package.json 同步", () => {
    expect(checkLockfiles(paths)).toEqual([]);
    expect(checkSinglePackage(paths)).toEqual([]);
    expect(checkLockSync(textOf("package.json"), lockText)).toEqual([]);
  });

  it("CI 的 Node 版本只來自 .nvmrc", () => {
    const workflows = files.filter((file) => /^\.github\/workflows\/.+\.ya?ml$/.test(file.path));
    expect(workflows.length).toBeGreaterThan(0);
    expect(workflows.flatMap((file) => checkCiNodeVersion(file.path, file.content ?? ""))).toEqual([]);
  });

  it("workflow 呼叫的腳本都存在", () => {
    const workflows = files.filter((file) => /^\.github\/workflows\/.+\.ya?ml$/.test(file.path));
    expect(workflows.flatMap((file) => checkWorkflowScripts(file.path, file.content ?? "", paths))).toEqual([]);
  });

  it("workflow 不要多餘的權限，也不引用已移除的 tools/ci/", () => {
    const text = textOf(".github/workflows/ci.yml");
    expect(text).not.toBe("");
    expect(text).not.toContain("pull-requests");
    expect(text).not.toContain("tools/ci/");
  });
});
