// 项目文件前端的浏览器检查。挂载真实的 frontend/index.js，宿主用一个内存里的假项目代替。
// run.mjs 读取 window.filesFrontendTests.ready 得到用例列表，逐个设置配色与视口宽度后调用 run(name)。
// 带 shot 的用例结束时界面停在要截图的状态。
let plugin = null;
const ready = import("/frontend/index.js").then((module) => {
  plugin = module;
});

const FOLDER = "/Users/demo/Projects/demo-site";
const PROJECT_NAME = "示例项目";
const LONG_NAME = `项目资料-${"segment-".repeat(16)}设计说明-final.txt`;
const SAMPLE_LINES = [
  "// 计算订单金额",
  "export function total(items) {",
  "  let sum = 0;",
  "  for (const item of items) {",
  "    sum += item.price * item.quantity;",
  "  }",
  "  return sum;",
  "}",
  "",
  'export const DEFAULT_CURRENCY = "CNY";',
  `export const NOTE = "${"很长的一行，用来检查换行。".repeat(12)}";`,
  ...Array.from({ length: 80 }, (_, index) => `const value${index + 12} = ${index + 12};`),
];
const README = [
  "# 安全测试报告",
  "",
  "本次测试覆盖 **登录**、**订单** 两个模块，详见 [测试记录](notes.md)。",
  "",
  "| 编号 | 问题 | 等级 |",
  "| --- | --- | --- |",
  "| 1 | 订单金额可被篡改 | 高 |",
  "| 2 | 登录缺少频率限制 | 中 |",
  "",
  "- [x] 复现问题",
  "- [ ] 复测",
  "",
  "```js",
  "const total = price * quantity;",
  "```",
  "",
  "![流程图](assets/flow.png)",
  "<script>window.injected = true</script>",
].join("\n");
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const COMMENT_LINE = 5;
const COMMENT_TEXT = "这里需要处理空值";

// 假项目：路径 → 内容；null 表示目录。
function fixture() {
  return new Map([
    ["assets", null], ["assets/flow.png", "png"],
    ["reports", null], ["reports/安全测试报告.md", README], ["reports/notes.md", "# 测试记录\n"], ["reports/broken.bin", undefined],
    ["src", null], ["src/app.js", SAMPLE_LINES.join("\n")], ["src/run.sh", "#!/bin/sh\necho ok\n"],
    [".gitignore", "node_modules/\n"], [LONG_NAME, "长文件名\n"], ["package.json", '{\n  "name": "demo",\n  "version": "1.0.0"\n}\n'],
  ]);
}

// Desktop 推送的 --xsec-* 主题变量（go/internal/app/webplugins.go 的 themeVars）。亮、暗两套取自 Desktop 的默认配色，
// 强调色是测试值。
const HOST_TOKENS = {
  light: {
    "color-mode": "light", "window-background": "#f7f7f8", "content-surface": "#ffffff", "bg-subtle": "#f0f0f2",
    "bg-hover": "#eaeaed", "text-primary": "#18181b", "text-secondary": "#62626b", "text-accent": "#18181b",
    accent: "#0169cc", "border-default": "#dcdce1", "border-subtle": "#e4e4e8", "on-accent": "#ffffff", focus: "#52525b",
    "status-error": "#b42318", "status-success": "#187344", "status-warning": "#8a5700", "radius-md": "8px",
    "radius-lg": "12px", "font-size-base": "14px", "font-scale": "1.000",
  },
  dark: {
    "color-mode": "dark", "window-background": "#111113", "content-surface": "#19191c", "bg-subtle": "#232327",
    "bg-hover": "#2d2d33", "text-primary": "#f4f4f5", "text-secondary": "#a1a1aa", "text-accent": "#f4f4f5",
    accent: "#4aa3ff", "border-default": "#35353c", "border-subtle": "#2a2a30", "on-accent": "#18181b", focus: "#d4d4d8",
    "status-error": "#ff938a", "status-success": "#7ad6a0", "status-warning": "#e9bd70", "radius-md": "8px",
    "radius-lg": "12px", "font-size-base": "14px", "font-scale": "1.000",
  },
};
const SURFACE = { light: "rgb(255, 255, 255)", dark: "rgb(25, 25, 28)" };

const CONTEXT = { workspace: { canAddComposerReference: true, binding: { projectId: "p1" } } };

const baseName = (path) => path.slice(path.lastIndexOf("/") + 1);
const parentPath = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const joinPath = (directory, name) => (directory ? `${directory}/${name}` : name);

// 假宿主：记录每一次调用，文件操作改内存里的项目。
function createHost(files, log, saved) {
  const meta = (path) => ({ name: baseName(path), path, is_dir: files.get(path) === null, size: files.get(path)?.length ?? 0 });
  const move = (from, to) => {
    for (const [path, content] of [...files]) {
      if (path !== from && !path.startsWith(`${from}/`)) continue;
      files.delete(path);
      if (to !== null) files.set(`${to}${path.slice(from.length)}`, content);
    }
  };
  const handlers = {
    "host.project.list": () => [{ id: "p1", name: PROJECT_NAME }],
    "host.fs.list": ({ path }) => ({
      folder_path: FOLDER,
      files: [...files.keys()].filter((item) => parentPath(item) === path).map(meta)
        .sort((a, b) => Number(b.is_dir) - Number(a.is_dir) || a.name.localeCompare(b.name)),
    }),
    "host.fs.read": ({ path }) => {
      if (typeof files.get(path) !== "string") throw new Error("文件不是 UTF-8 文本");
      return { content: files.get(path) };
    },
    "host.fs.readImage": () => ({ mimeType: "image/png", data: PIXEL }),
    "host.fs.search": ({ query }) => ({
      entries: [...files.keys()].filter((path) => baseName(path).toLowerCase().includes(query.toLowerCase()))
        .map((path) => ({ relativePath: path, name: baseName(path), isDirectory: files.get(path) === null, size: 1 })),
    }),
    "host.fs.create": ({ path, isDirectory }) => {
      if (files.has(path)) throw new Error("同名文件已经存在");
      files.set(path, isDirectory ? null : "");
      return { path, name: baseName(path), isDirectory };
    },
    "host.fs.rename": ({ path, newName }) => {
      const to = joinPath(parentPath(path), newName);
      if (files.has(to)) throw new Error("同名文件已经存在");
      move(path, to);
      return { path: to, name: newName };
    },
    "host.fs.trash": ({ path }) => { move(path, null); return {}; },
    "host.fs.openers": () => ({
      platform: "darwin",
      editors: [{ id: "vscode", name: "VS Code", folders: true }, { id: "text", name: "文本编辑", folders: false }],
    }),
    "host.fs.open": () => ({}),
    "host.clipboard.writeText": () => ({}),
    "host.workspace.composer.insert": () => ({}),
  };
  return {
    apiVersion: "2.7.0",
    getState: () => saved.value,
    setState: (value) => { saved.value = value; },
    request(method, params = {}) {
      log.push({ method, params });
      const handler = handlers[method];
      if (!handler) return Promise.reject(new Error(`未预期的宿主方法：${method}`));
      return new Promise((resolve) => resolve(handler(params)));
    },
  };
}

// ---- 断言与操作 ----

function waitFor(description, probe, timeout = 10_000) {
  const deadline = performance.now() + timeout;
  return new Promise((resolve, reject) => {
    const tick = () => {
      const value = probe();
      if (value) resolve(value);
      else if (performance.now() > deadline) reject(new Error(`等待超时：${description}`));
      else setTimeout(tick, 20);
    };
    tick();
  });
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function expectEqual(actual, expected, label) {
  expect(actual === expected, `${label}：期望 ${expected}，实际 ${actual}`);
}

const visible = (element) => Boolean(element) && element.getClientRects().length > 0;
const find = (root, selector, label) => [...root.querySelectorAll(selector)].find((item) => item.getAttribute("aria-label") === label && visible(item)) ?? null;

function need(root, selector, label) {
  const found = label === undefined ? root.querySelector(selector) : find(root, selector, label);
  expect(found, `页面上没有：${label ?? selector}`);
  return found;
}

const click = (root, label, selector = "button") => need(root, selector, label).click();
const row = (root, path) => [...root.querySelectorAll("button.tree-row")].find((item) => item.dataset.path === path) ?? null;
const waitRow = (root, path) => waitFor(`文件树里的 ${path}`, () => row(root, path));

function key(element, name, options = {}) {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...options }));
}

function type(input, value) {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function contextMenu(element) {
  const rect = element.getBoundingClientRect();
  element.dispatchEvent(new MouseEvent("contextmenu", {
    bubbles: true, cancelable: true, clientX: rect.left + Math.min(rect.width / 2, 80), clientY: rect.top + rect.height / 2,
  }));
}

async function menu(root) {
  const node = await waitFor("菜单", () => root.querySelector(".menu.is-placed"));
  const rect = node.getBoundingClientRect();
  expect(rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight, "菜单超出视口");
  return node;
}

const menuLabels = (node) => [...node.querySelectorAll(".menu-label")].map((item) => item.textContent);
const choose = (node, label) => need(node, "button.menu-item", label).click();

const calls = (log, method) => log.filter((item) => item.method === method).map((item) => item.params);

async function called(log, method, expected) {
  await waitFor(`调用 ${method}`, () => calls(log, method).some((params) => JSON.stringify(params) === JSON.stringify(expected)))
    .catch(() => {
      throw new Error(`${method} 没有以 ${JSON.stringify(expected)} 调用，实际 ${JSON.stringify(calls(log, method))}`);
    });
}

function expectLayout(root) {
  const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
  expect(scrollWidth <= clientWidth, `页面横向溢出：${scrollWidth} > ${clientWidth}`);
  expect(scrollHeight <= clientHeight, `页面纵向溢出：${scrollHeight} > ${clientHeight}`);
  for (const button of root.querySelectorAll(".bar-actions button")) {
    if (!visible(button)) continue;
    const rect = button.getBoundingClientRect();
    expect(rect.left >= 0 && rect.right <= innerWidth + 0.5, `路径栏按钮超出视口：${button.getAttribute("aria-label")}`);
  }
}

// ---- 挂载 ----

let mounted = null;

async function mount(testCase) {
  mounted?.instance.dispose();
  const style = document.documentElement.style;
  style.cssText = "";
  const tokens = testCase.kind === "fallback" ? {} : { ...HOST_TOKENS[testCase.scheme], ...(testCase.kind === "font" ? { "font-scale": "1.250" } : {}) };
  for (const [name, value] of Object.entries(tokens)) style.setProperty(`--xsec-${name}`, value);
  const files = fixture();
  const log = [];
  const saved = { value: undefined };
  const root = document.createElement("div");
  root.setAttribute("data-xsec-plugin-root", "");
  document.body.replaceChildren(root);
  const host = createHost(files, log, saved);
  const instance = plugin.activate(host);
  mounted = { instance, root, log, files, host, saved };
  await instance.mount(root, CONTEXT);
  await waitRow(root, "src");
  return mounted;
}

const isNarrow = () => innerWidth < 600;

async function openFile(root, path) {
  if (isNarrow() && !visible(row(root, "src"))) click(root, "显示或隐藏文件树");
  const parts = path.split("/");
  for (let depth = 1; depth < parts.length; depth += 1) {
    const directory = parts.slice(0, depth).join("/");
    const node = await waitRow(root, directory);
    if (node.getAttribute("aria-expanded") !== "true") node.click();
  }
  (await waitRow(root, path)).click();
  await waitFor(`打开 ${path}`, () => root.querySelector(".preview-body > :not(.ui-skeleton):not(.ui-empty), .preview-body > .ui-empty button"));
}

// ---- 用例 ----

// 截图用例：展开目录、打开一个代码文件和一个 Markdown 报告。
async function runOverview(testCase) {
  const { root } = await mount(testCase);
  await openFile(root, "src/app.js");
  expectLayout(root);
  expectEqual([...root.querySelectorAll(".crumb")].map((item) => item.textContent).join("/"), `${PROJECT_NAME}/src/app.js`, "路径栏");
  expect(root.querySelector(".tok-keyword"), "代码没有高亮");
  expectEqual(getComputedStyle(document.documentElement).backgroundColor, SURFACE[testCase.scheme], "页面底色");
  const treeVisible = visible(root.querySelector(".tree-pane"));
  expectEqual(treeVisible, !isNarrow(), "打开文件后文件树是否可见");
}

async function runMenu(testCase) {
  const { root } = await mount(testCase);
  await openFile(root, "src/app.js");
  if (isNarrow()) click(root, "显示或隐藏文件树");
  contextMenu(await waitRow(root, "src/app.js"));
  const node = await menu(root);
  const labels = menuLabels(node);
  for (const label of ["打开", "用默认程序打开", "用 VS Code 打开", "在访达中显示", "添加到会话", "复制路径", "复制相对路径", "复制名称", "重命名", "移到废纸篓"]) {
    // .js 不在默认程序的扩展名里。
    if (label === "用默认程序打开") expect(!labels.includes(label), "脚本文件不应提供“用默认程序打开”");
    else expect(labels.includes(label), `右键菜单缺少“${label}”：${labels}`);
  }
}

async function runReport(testCase) {
  const { root, log } = await mount(testCase);
  await openFile(root, "reports/安全测试报告.md");
  await waitFor("Markdown", () => root.querySelector(".markdown h1"));
  expectLayout(root);
  expect(!window.injected && !root.querySelector(".markdown script"), "Markdown 里的脚本被执行或插入");
  expect(root.querySelector(".markdown table td"), "表格没有渲染");
  await waitFor("图片", () => root.querySelector(".markdown img")?.src.startsWith("data:image/png"));
  await called(log, "host.fs.readImage", { path: "reports/assets/flow.png" });
  click(root, "查看源码");
  await waitFor("源码视图", () => root.querySelector(".code"));
  click(root, "查看渲染效果");
  await waitFor("渲染视图", () => root.querySelector(".markdown"));
  [...root.querySelectorAll(".md-link")].find((item) => item.textContent === "测试记录").click();
  await waitFor("链接打开的页签", () => find(root, "button", "页签 notes.md"));
  click(root, "页签 安全测试报告.md");
  await waitFor("回到报告", () => root.querySelector(".markdown table"));
}

// 预览的文件可能来自测试目标：让正则长时间回溯的内容不能卡住页面。回溯时这里要几十秒到几分钟。
async function runHostileMarkdown(testCase) {
  const { root, files } = await mount(testCase);
  files.set("reports/hostile.md", [
    "## 用 C# 写的 PoC ##",
    `# a${" ".repeat(20_000)}b`,
    "[a](".repeat(20_000),
    "[".repeat(100_000),
    `|${" ".repeat(100_000)}x`,
    ...Array.from({ length: 30 }, () => "[a](".repeat(900)),
    ...Array.from({ length: 30 }, () => "[".repeat(3_900)),
    ...Array.from({ length: 30 }, () => `[a](${" ".repeat(3_900)}`),
    "[带标题的链接](<notes.md> \"标题\")",
    "",
    `# 超长标题行 ${"a".repeat(5_000)}`,
    "",
    `超长段落行 **不加粗** ${"a".repeat(5_000)}`,
  ].join("\n"));
  const started = performance.now();
  await openFile(root, "reports/hostile.md");
  await waitFor("Markdown", () => root.querySelector(".markdown h2"));
  const elapsed = performance.now() - started;
  expect(elapsed < 10_000, `渲染用了 ${Math.round(elapsed)} 毫秒`);
  expectEqual(root.querySelector(".markdown h2").textContent, "用 C# 写的 PoC", "标题");
  expect([...root.querySelectorAll(".md-link")].some((item) => item.textContent === "带标题的链接" && item.title === "notes.md"), "链接没有解析");
  const paragraphs = [...root.querySelectorAll(".markdown p")].map((item) => item.textContent);
  expect(paragraphs.some((text) => text.includes("# 超长标题行")), "超长的行不应解析为标题");
  expect(paragraphs.some((text) => text.includes("超长段落行 **不加粗**")), "超长的行不应做行内解析");
}

async function runCopyAndOpen(testCase) {
  const { root, log, saved } = await mount(testCase);
  await openFile(root, "src/app.js");
  click(root, "复制路径");
  await called(log, "host.clipboard.writeText", { text: `${FOLDER}/src/app.js` });
  contextMenu(need(root, ".crumb", "定位 src"));
  choose(await menu(root), "复制相对路径");
  await called(log, "host.clipboard.writeText", { text: "src" });

  click(root, "用 VS Code 打开");
  await called(log, "host.fs.open", { path: "src/app.js", with: "vscode" });
  click(root, "选择打开方式");
  choose(await menu(root), "在访达中显示");
  await called(log, "host.fs.open", { path: "src/app.js", with: "reveal" });
  await waitFor("记住打开方式", () => find(root, "button.open-main", "在访达中显示"));
  expectEqual(saved.value?.opener, "reveal", "保存的打开方式");

  click(root, "添加到会话");
  await called(log, "host.workspace.composer.insert", { kind: "path", reference: { path: "src/app.js", expectedIsDirectory: false } });
}

async function runRename(testCase) {
  const { root, log } = await mount(testCase);
  await openFile(root, "src/app.js");
  key(await waitRow(root, "src/app.js"), "F2");
  let input = await waitFor("改名输入框", () => find(root, "input", "新名称"));
  await waitFor("选中文件名", () => input.selectionEnd === 3 && input.selectionStart === 0);
  type(input, "main.js");
  key(input, "Enter");
  await called(log, "host.fs.rename", { path: "src/app.js", newName: "main.js" });
  await waitRow(root, "src/main.js");
  await waitFor("页签改名", () => find(root, "button", "页签 main.js"));
  await waitFor("预览仍是原内容", () => root.querySelector(".tok-keyword"));

  // 改目录名后，打开着的页签跟着移动。
  contextMenu(row(root, "src"));
  choose(await menu(root), "重命名");
  input = await waitFor("改名输入框", () => find(root, "input", "新名称"));
  type(input, "lib");
  key(input, "Enter");
  await waitRow(root, "lib/main.js");
  await waitFor("页签路径跟着目录", () => find(root, "button", "页签 main.js")?.title === "lib/main.js");

  // 重名时提示错误，输入框保留；Esc 放弃。
  key(row(root, "package.json"), "F2");
  input = await waitFor("改名输入框", () => find(root, "input", "新名称"));
  type(input, ".gitignore");
  key(input, "Enter");
  const toast = await waitFor("错误提示", () => root.querySelector(".ui-toast.is-error:not([hidden])"));
  expect(toast.textContent.includes("同名文件已经存在"), `错误提示没有带原因：${toast.textContent}`);
  key(need(root, "input", "新名称"), "Escape");
  await waitRow(root, "package.json");
}

async function runCreateAndTrash(testCase) {
  const { root, log } = await mount(testCase);
  contextMenu(row(root, "src"));
  choose(await menu(root), "新建文件");
  let input = await waitFor("新建输入框", () => find(root, "input", "新文件名称"));
  type(input, "a/b");
  key(input, "Enter");
  await waitFor("名称校验", () => root.querySelector(".ui-toast.is-error:not([hidden])"));
  expectEqual(calls(log, "host.fs.create").length, 0, "无效名称不应调用宿主");
  type(input, "util.js");
  key(input, "Enter");
  await called(log, "host.fs.create", { path: "src/util.js", isDirectory: false });
  await waitFor("新文件打开页签", () => find(root, "button", "页签 util.js"));

  if (isNarrow()) click(root, "显示或隐藏文件树");
  click(root, "新建文件夹");
  input = await waitFor("新建输入框", () => find(root, "input", "新文件夹名称"));
  type(input, "dist");
  key(input, "Enter");
  await called(log, "host.fs.create", { path: "src/dist", isDirectory: true });

  // 取消时不删除。
  key(await waitRow(root, "src/util.js"), "Delete");
  let dialog = await waitFor("确认框", () => root.querySelector(".dialog"));
  click(dialog, "取消");
  expectEqual(calls(log, "host.fs.trash").length, 0, "取消后不应删除");
  key(row(root, "src/util.js"), "Delete");
  dialog = await waitFor("确认框", () => root.querySelector(".dialog"));
  click(dialog, "移到废纸篓");
  await called(log, "host.fs.trash", { path: "src/util.js" });
  await waitFor("页签关闭", () => !find(root, "button", "页签 util.js"));
  await waitFor("文件树移除", () => !row(root, "src/util.js"));
}

async function runSearchAndFind(testCase) {
  const { root, log } = await mount(testCase);
  const filter = need(root, "input", "筛选文件");
  type(filter, "报告");
  await called(log, "host.fs.search", { query: "报告" });
  const result = await waitRow(root, "reports/安全测试报告.md");
  expect(result.textContent.includes("reports"), "搜索结果没有显示所在目录");
  key(filter, "Escape");
  await waitRow(root, "src");

  await openFile(root, "src/app.js");
  key(need(root, ".preview-body"), "f", { ctrlKey: true });
  const input = await waitFor("查找框", () => find(root, "input", "在文件中查找"));
  type(input, "price");
  expectEqual(root.querySelectorAll("mark.find-match").length, 1, "匹配数");
  type(input, "value1");
  const count = root.querySelectorAll("mark.find-match").length;
  expect(count > 1, "匹配数应大于 1");
  key(input, "Enter");
  expect(need(root, ".find-bar").textContent.includes(`2/${count}`), "回车没有跳到下一个");
  key(input, "Escape");
  await waitFor("关闭查找", () => !root.querySelector("mark.find-match"));
}

async function runTabs(testCase) {
  const { root, host, saved, log } = await mount(testCase);
  await openFile(root, "src/app.js");
  await openFile(root, "src/run.sh");
  // 单击打开的是预览页签，下一个单击替换它。
  expectEqual(root.querySelectorAll(".tab").length, 1, "预览页签数");
  (await waitRow(root, "src/run.sh")).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  await openFile(root, "package.json");
  expectEqual(root.querySelectorAll(".tab").length, 2, "固定后再打开的页签数");

  // 重新挂载后恢复页签和展开的目录。
  mounted.instance.dispose();
  const again = plugin.activate({ ...host, getState: () => saved.value });
  mounted.instance = again;
  log.length = 0;
  await again.mount(root, CONTEXT);
  await waitRow(root, "src/app.js");
  await waitFor("恢复的页签", () => find(root, "button", "页签 run.sh") && find(root, "button", "页签 package.json"));

  contextMenu(need(root, "button", "页签 package.json"));
  choose(await menu(root), "关闭其他");
  await waitFor("只剩一个页签", () => root.querySelectorAll(".tab").length === 1);
}

async function runFailures(testCase) {
  const { root, log } = await mount(testCase);
  await openFile(root, "reports/broken.bin");
  await waitFor("读取失败", () => root.querySelector(".preview-body .ui-empty"));
  expect(root.querySelector(".preview-body").textContent.includes("文件不是 UTF-8 文本"), "没有显示失败原因");
  click(need(root, ".preview-body"), "在访达中显示");
  await called(log, "host.fs.open", { path: "reports/broken.bin", with: "reveal" });
  await openFile(root, "assets/flow.png");
  await waitFor("图片预览", () => root.querySelector(".image-view img")?.naturalWidth === 1);
}

async function runComment(testCase) {
  const { root, log } = await mount(testCase);
  await openFile(root, "src/app.js");
  click(root, `评论第 ${COMMENT_LINE} 行`);
  const input = await waitFor("行评论编辑框", () => root.querySelector("[data-comment-input]"));
  type(input, COMMENT_TEXT);
  const editor = need(root, ".line-comment").getBoundingClientRect();
  expect(editor.left >= 0 && editor.right <= innerWidth, "行评论编辑框超出视口");
  if (testCase.shot) return;
  click(root, "添加到对话框");
  await waitFor("提交后关闭行评论", () => !root.querySelector(".line-comment"));
  await called(log, "host.workspace.composer.insert", {
    kind: "line-comment",
    reference: { comment: COMMENT_TEXT, expectedLine: SAMPLE_LINES[COMMENT_LINE - 1], line: COMMENT_LINE, path: "src/app.js" },
  });
}

async function runWidth(testCase) {
  const { root } = await mount(testCase);
  await openFile(root, LONG_NAME);
  expectLayout(root);
  if (testCase.kind === "font") expectEqual(getComputedStyle(document.documentElement).fontSize, "17.5px", "根字号（字体缩放 1.25）");
}

const RUNNERS = {
  overview: runOverview, menu: runMenu, report: runReport, hostile: runHostileMarkdown, copy: runCopyAndOpen, rename: runRename, create: runCreateAndTrash,
  search: runSearchAndFind, tabs: runTabs, failures: runFailures, comment: runComment, width: runWidth, font: runWidth, fallback: runWidth,
};

const cases = [];
const add = (kind, scheme, width, shot = null) => cases.push({ name: `${scheme} ${width}px ${kind}${shot ? " 截图" : ""}`, kind, scheme, width, shot });
for (const scheme of ["light", "dark"]) {
  add("overview", scheme, 760, "code");
  add("report", scheme, 760, "report");
  add("menu", scheme, 760, "menu");
  add("comment", scheme, 760, "comment");
  add("overview", scheme, 420, "narrow");
}
for (const kind of ["hostile", "copy", "rename", "create", "search", "tabs", "failures", "comment"]) {
  add(kind, "light", 900);
}
for (const kind of ["rename", "create", "menu"]) add(kind, "dark", 360);
for (const width of [1440, 880, 560, 320]) add("width", "light", width);
add("font", "light", 320);
add("fallback", "dark", 560);

async function run(name) {
  try {
    await ready;
    const testCase = cases.find((item) => item.name === name);
    expect(testCase, `没有这个用例：${name}`);
    await new Promise((resolve) => setTimeout(resolve, 30));
    await RUNNERS[testCase.kind](testCase);
    // 等在途的重画结束，截图才稳定。
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { name, ok: true };
  } catch (error) {
    return { name, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

window.filesFrontendTests = {
  ready: ready.then(() => cases.map(({ name, width, scheme, shot }) => ({ name, width, scheme, shot }))),
  run,
};
