// frontend-src/api.js
function createApi(host) {
  const request = (method, params) => host.request(method, params);
  return {
    projects: () => request("host.project.list", {}),
    list: (directory) => request("host.fs.list", { path: directory }),
    read: (path) => request("host.fs.read", { path }),
    readImage: (path) => request("host.fs.readImage", { path }),
    search: (query) => request("host.fs.search", { query }),
    create: (path, isDirectory) => request("host.fs.create", { path, isDirectory }),
    rename: (path, newName) => request("host.fs.rename", { path, newName }),
    trash: (path) => request("host.fs.trash", { path }),
    openers: () => request("host.fs.openers", {}),
    open: (path, opener) => request("host.fs.open", { path, with: opener }),
    copy: (text2) => request("host.clipboard.writeText", { text: text2 }),
    addPath: (entry) => request("host.workspace.composer.insert", { kind: "path", reference: entry }),
    addLineComment: (comment) => request("host.workspace.composer.insert", { kind: "line-comment", reference: comment })
  };
}

// frontend-src/model.js
var MAX_COMMENT_CHARACTERS = 32768;
var MAX_PREVIEW_LINES = 5e3;
var MAX_SEARCH_RESULTS = 50;
var KILOBYTE = 1024;
var MEGABYTE = KILOBYTE * KILOBYTE;
var IMAGE_EXTENSIONS = /* @__PURE__ */ new Set(["bmp", "gif", "ico", "jpeg", "jpg", "png", "svg", "webp"]);
var MARKDOWN_EXTENSIONS = /* @__PURE__ */ new Set(["md", "markdown"]);
var DOCUMENT_EXTENSIONS = new Set("7z bmp csv doc docx gif gz har ini jpeg jpg json log markdown md mov mp3 mp4 odp ods odt pcap pcapng pdf png ppt pptx rtf tar toml tsv txt wav webp xls xlsx xml yaml yml zip".split(" "));
function text(value, label) {
  if (typeof value !== "string" || !value) throw new Error(`${label}格式无效`);
  return value;
}
function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function fileEntry(value) {
  if (!isObject(value) || typeof value.is_dir !== "boolean" || !Number.isFinite(value.size)) {
    throw new Error("项目文件元数据格式无效");
  }
  return { name: text(value.name, "文件名"), path: text(value.path, "文件路径"), isDirectory: value.is_dir, size: value.size };
}
function listing(value) {
  if (!isObject(value) || !Array.isArray(value.files)) throw new Error("项目文件列表结果无效");
  return { entries: value.files.map(fileEntry), folderPath: typeof value.folder_path === "string" ? stripVerbatim(value.folder_path) : "" };
}
function searchEntries(value) {
  if (!isObject(value) || !Array.isArray(value.entries)) throw new Error("搜索结果无效");
  return value.entries.filter((item) => item.relativePath).map((item) => ({
    name: item.name || baseName(item.relativePath),
    path: text(item.relativePath, "文件路径"),
    isDirectory: item.isDirectory === true,
    size: Number.isFinite(item.size) ? item.size : 0
  }));
}
function fileContent(value) {
  if (!isObject(value) || typeof value.content !== "string") throw new Error("文件读取结果无有效文本内容");
  return value.content;
}
function openerList(value) {
  if (!isObject(value) || !Array.isArray(value.editors)) throw new Error("可用的打开方式结果无效");
  return {
    platform: String(value.platform ?? ""),
    editors: value.editors.map((item) => ({ id: text(item.id, "编辑器标识"), name: text(item.name, "编辑器名称"), folders: item.folders === true }))
  };
}
function stripVerbatim(path) {
  if (path.startsWith("\\\\?\\UNC\\")) return `\\\\${path.slice(8)}`;
  return path.startsWith("\\\\?\\") ? path.slice(4) : path;
}
function absolutePath(folderPath, relative) {
  if (!relative) return folderPath;
  const separator2 = folderPath.includes("\\") ? "\\" : "/";
  const root = folderPath.endsWith(separator2) ? folderPath.slice(0, -1) : folderPath;
  return `${root}${separator2}${relative.split("/").join(separator2)}`;
}
function baseName(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}
function parentPath(path) {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}
function joinPath(directory, name) {
  return directory ? `${directory}/${name}` : name;
}
function ancestors(path) {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"));
}
function isInside(path, directory) {
  return path === directory || path.startsWith(`${directory}/`);
}
function movedPath(path, from, to) {
  return isInside(path, from) ? `${to}${path.slice(from.length)}` : path;
}
function extension(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}
function previewKind(name) {
  const ext = extension(name);
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  return MARKDOWN_EXTENSIONS.has(ext) ? "markdown" : "text";
}
function opensWithDefaultApp(name) {
  return DOCUMENT_EXTENSIONS.has(extension(name));
}
function previewLines(content) {
  const lines = content.split(/\r?\n/, MAX_PREVIEW_LINES + 1);
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return { lines: lines.slice(0, MAX_PREVIEW_LINES), truncated: lines.length > MAX_PREVIEW_LINES };
}
function formatFileSize(size) {
  if (size < KILOBYTE) return `${size} B`;
  if (size < MEGABYTE) return `${(size / KILOBYTE).toFixed(size < KILOBYTE * 10 ? 1 : 0)} KB`;
  return `${(size / MEGABYTE).toFixed(1)} MB`;
}
function checkName(value) {
  const name = value.trim();
  if (!name) throw new Error("名称不能为空");
  if (name === "." || name === ".." || /[/\\]/.test(name)) throw new Error("名称不能包含 / 或 \\，也不能是 . 或 ..");
  return name;
}
function projectId(context) {
  const id = context?.workspace?.binding?.projectId;
  return typeof id === "string" ? id : "";
}
function composerWritable(context) {
  return context?.workspace?.canAddComposerReference === true;
}
function commentText(value) {
  const comment = text(value, "评论").trim();
  if (!comment || comment.length > MAX_COMMENT_CHARACTERS) throw new Error("评论内容无效");
  return comment;
}
function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}
function platformWords(platform) {
  if (platform === "darwin") return { reveal: "在访达中显示", trash: "废纸篓", mod: "⌘", mac: true };
  if (platform === "windows") return { reveal: "在资源管理器中显示", trash: "回收站", mod: "Ctrl+", mac: false };
  return { reveal: "在文件管理器中显示", trash: "回收站", mod: "Ctrl+", mac: false };
}

// frontend-src/icons.js
var SVG_NAMESPACE = "http://www.w3.org/2000/svg";
var iconPaths = {
  alert: ["circle:12:12:9", "path:M12 8v5", "path:M12 16.5v.01"],
  at: ["circle:12:12:4", "path:M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"],
  check: ["circle:12:12:9", "path:M8.5 12.5l2.5 2.5 4.5-5"],
  chevronDown: ["path:M6 9l6 6 6-6"],
  chevronRight: ["path:M9 6l6 6-6 6"],
  chevronUp: ["path:M6 15l6-6 6 6"],
  close: ["path:M6 6l12 12", "path:M18 6 6 18"],
  code: ["path:M9 8l-4 4 4 4", "path:M15 8l4 4-4 4"],
  collapse: ["path:M4 5h16", "path:M8 10l4 4 4-4", "path:M4 19h16"],
  copy: ["path:M9 9h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1Z", "path:M5 15H4V5a1 1 0 0 1 1-1h10v1"],
  external: ["path:M14 4h6v6", "path:M20 4l-9 9", "path:M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"],
  eye: ["path:M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z", "circle:12:12:3"],
  file: ["path:M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z", "path:M14 3v5h5"],
  filePlus: ["path:M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z", "path:M14 3v5h5", "path:M12 11v6", "path:M9 14h6"],
  folder: ["path:M3 7a2 2 0 0 1 2-2h4.5l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"],
  folderOpen: ["path:M3 17V7a2 2 0 0 1 2-2h4.5l2 2H18a2 2 0 0 1 2 2v1", "path:M3 17l2.2-5.6A2 2 0 0 1 7 10h13.5a1 1 0 0 1 .9 1.4L19 17.7a2 2 0 0 1-1.9 1.3H5a2 2 0 0 1-2-2Z"],
  folderPlus: ["path:M3 7a2 2 0 0 1 2-2h4.5l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z", "path:M12 10.5v6", "path:M9 13.5h6"],
  message: ["path:M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.7-.9L3 21l1.8-4.6a8.4 8.4 0 0 1-.9-3.9 8.4 8.4 0 0 1 8.4-8.4 8.5 8.5 0 0 1 8.7 7.5Z"],
  pencil: ["path:M4 20h4L19 9l-4-4L4 16Z", "path:M13.5 6.5l4 4"],
  plus: ["path:M12 5v14", "path:M5 12h14"],
  refresh: ["path:M20 11a8 8 0 0 0-14.3-4.3L4 8.5", "path:M4 4v4.5h4.5", "path:M4 13a8 8 0 0 0 14.3 4.3l1.7-1.8", "path:M20 20v-4.5h-4.5"],
  search: ["circle:11:11:7", "path:M20 20l-4-4"],
  trash: ["path:M4 7h16", "path:M10 4h4", "path:M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12", "path:M10 11v5", "path:M14 11v5"],
  tree: ["path:M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z", "path:M14 4v16"],
  wrap: ["path:M4 6h16", "path:M4 12h13a3 3 0 0 1 0 6h-4", "path:M15 15l-2.5 3 2.5 3", "path:M4 18h5"]
};
var fileTypes = [
  ["md markdown", "M↓", "blue"],
  ["js mjs cjs jsx", "JS", "yellow"],
  ["ts tsx mts cts", "TS", "blue"],
  ["py pyw", "PY", "green"],
  ["go", "GO", "cyan"],
  ["rs", "RS", "orange"],
  ["java kt class jar", "JA", "orange"],
  ["c h cc cpp hpp cs", "C", "purple"],
  ["php", "PHP", "purple"],
  ["rb", "RB", "red"],
  ["json jsonc jsonl har", "{ }", "yellow"],
  ["yaml yml toml ini conf cfg env", "≡", "purple"],
  ["html htm xml svg vue svelte", "<>", "orange"],
  ["css scss less", "#", "blue"],
  ["sh bash zsh ps1 bat cmd command", ">_", "green"],
  ["sql db sqlite", "DB", "cyan"],
  ["pdf", "PDF", "red"],
  ["zip gz tar 7z rar tgz apk ipa", "ZIP", "yellow"],
  ["png jpg jpeg gif webp bmp ico", "IMG", "purple"],
  ["pcap pcapng", "NET", "cyan"],
  ["log txt csv tsv", "TXT", "gray"]
];
var fileTypeByExtension = new Map(fileTypes.flatMap(([names, label, tone]) => names.split(" ").map((name) => [name, { label, tone }])));
function svgElement(name) {
  return document.createElementNS(SVG_NAMESPACE, name);
}
function appendShape(svg, descriptor) {
  const [kind, ...values] = descriptor.split(":");
  const node = svgElement(kind);
  if (kind === "circle") ["cx", "cy", "r"].forEach((name, index) => node.setAttribute(name, values[index]));
  if (kind === "path") node.setAttribute("d", values.join(":"));
  svg.append(node);
}
function baseSvg(size, viewBox) {
  const svg = svgElement("svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("height", String(size));
  svg.setAttribute("width", String(size));
  svg.setAttribute("viewBox", viewBox);
  return svg;
}
function icon(name, size = 16) {
  const svg = baseSvg(size, "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("stroke-width", size <= 12 ? "2.5" : "1.75");
  for (const descriptor of iconPaths[name] ?? []) appendShape(svg, descriptor);
  return svg;
}
function fileIcon(fileName, size = 16) {
  const dot = fileName.lastIndexOf(".");
  const type = fileTypeByExtension.get(fileName.slice(dot + 1).toLowerCase());
  if (!type || dot < 0) {
    const plain = icon("file", size);
    plain.setAttribute("class", "file-icon");
    return plain;
  }
  const svg = baseSvg(size, "0 0 16 16");
  svg.setAttribute("class", `file-icon tone-${type.tone}`);
  const label = svgElement("text");
  label.setAttribute("x", "8");
  label.setAttribute("y", "8.5");
  label.setAttribute("text-anchor", "middle");
  label.setAttribute("dominant-baseline", "middle");
  label.setAttribute("font-size", type.label.length > 2 ? "6.5" : "9");
  label.setAttribute("font-weight", "700");
  label.setAttribute("fill", "currentColor");
  label.textContent = type.label;
  svg.append(label);
  return svg;
}

// frontend-src/menus.js
var separator = "-";
function openItems(controller, path, isDirectory, options) {
  return controller.openersFor(path, isDirectory).map((opener) => ({
    label: opener.label,
    icon: opener.icon,
    run: () => void controller.openWith(path, opener.id, options)
  }));
}
function copyItems(controller, path) {
  const words = controller.words();
  const items = [
    { label: "复制路径", icon: "copy", hint: words.mac ? "⌘C" : "Ctrl+C", run: () => void controller.copyPath(path) },
    { label: "复制相对路径", run: () => void controller.copyRelativePath(path) }
  ];
  if (path) items.push({ label: "复制名称", run: () => void controller.copy(path.slice(path.lastIndexOf("/") + 1), "名称") });
  return items;
}
function composerItem(controller, path, isDirectory) {
  return {
    label: "添加到会话",
    icon: "at",
    disabled: !controller.composerWritable,
    run: () => void controller.addPath(path, isDirectory)
  };
}
function changeItems(controller, path, isDirectory) {
  const words = controller.words();
  return [
    { label: "重命名", icon: "pencil", hint: "F2", run: () => void controller.startRename(path) },
    {
      label: `移到${words.trash}`,
      icon: "trash",
      danger: true,
      hint: words.mac ? "⌘⌫" : "Delete",
      run: () => controller.askTrash(path, isDirectory)
    }
  ];
}
function createItems(controller, directory) {
  return [
    { label: "新建文件", icon: "filePlus", run: () => void controller.startCreate(directory, false) },
    { label: "新建文件夹", icon: "folderPlus", run: () => void controller.startCreate(directory, true) }
  ];
}
function entryMenu(controller, entry) {
  const { path, isDirectory } = entry;
  if (isDirectory) {
    return [
      ...createItems(controller, path),
      separator,
      ...openItems(controller, path, true),
      separator,
      composerItem(controller, path, true),
      ...copyItems(controller, path),
      separator,
      ...changeItems(controller, path, true),
      separator,
      { label: "刷新", icon: "refresh", run: () => void controller.loadDirectory(path) }
    ];
  }
  return [
    { label: "打开", icon: "file", run: () => void controller.openFile(path, { pin: true }) },
    separator,
    ...openItems(controller, path, false),
    separator,
    composerItem(controller, path, false),
    ...copyItems(controller, path),
    separator,
    ...changeItems(controller, path, false)
  ];
}
function rootMenu(controller) {
  return [
    ...createItems(controller, ""),
    separator,
    ...openItems(controller, "", true),
    separator,
    ...copyItems(controller, ""),
    separator,
    { label: "全部折叠", icon: "collapse", run: () => controller.collapseAll() },
    { label: "刷新", icon: "refresh", run: () => void controller.refresh() }
  ];
}
function tabMenu(controller, path) {
  const others = controller.state.tabs.map((tab) => tab.path).filter((item) => item !== path);
  return [
    { label: "关闭", icon: "close", run: () => controller.closeTabs([path]) },
    { label: "关闭其他", disabled: !others.length, run: () => controller.closeTabs(others) },
    { label: "全部关闭", run: () => controller.closeTabs([path, ...others]) },
    separator,
    { label: "在文件树中定位", icon: "tree", run: () => void controller.reveal(path) },
    separator,
    ...entryMenu(controller, { path, isDirectory: false }).slice(2)
  ];
}
function openMenu(controller, path) {
  return openItems(controller, path, false, { remember: true });
}
function previewMenu(controller, path, selection) {
  return [
    ...selection ? [{ label: "复制", icon: "copy", hint: controller.words().mac ? "⌘C" : "Ctrl+C", run: () => void controller.copy(selection, "所选内容") }, separator] : [],
    { label: "在文件中查找", icon: "search", hint: controller.words().mac ? "⌘F" : "Ctrl+F", run: () => controller.openFind() },
    { label: controller.state.wrap ? "取消自动换行" : "自动换行", icon: "wrap", run: () => controller.toggleWrap() },
    separator,
    ...entryMenu(controller, { path, isDirectory: false }).slice(2)
  ];
}

// frontend-src/view-utils.js
function element(name, className, content) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (content !== void 0) node.textContent = content;
  return node;
}
function actionButton(className, label, onClick) {
  const button = element("button", className);
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.addEventListener("click", onClick);
  return button;
}
function iconButton(className, label, iconName, onClick, size = 16) {
  const button = actionButton(`ui-button is-ghost is-icon ${className}`, label, onClick);
  button.title = label;
  button.append(icon(iconName, size));
  return button;
}
function errorNotice(message, retry) {
  const notice = element("div", "ui-notice");
  notice.setAttribute("role", "alert");
  notice.append(icon("alert", 14), element("span", "", message));
  if (retry) {
    const button = actionButton("ui-button", "重试", retry);
    button.textContent = "重试";
    notice.append(button);
  }
  return notice;
}
function emptyPanel(message, { iconName = "folderOpen", detail = "", error = false, actions = [] } = {}) {
  const panel = element("section", `ui-empty${error ? " is-error" : ""}`);
  if (error) panel.setAttribute("role", "alert");
  const mark = element("span", "ui-empty-mark");
  mark.append(icon(iconName, 20));
  panel.append(mark, element("strong", "", message));
  if (detail) panel.append(element("p", "", detail));
  if (actions.length) {
    const row = element("div", "ui-empty-actions");
    for (const [label, run] of actions) {
      const button = actionButton("ui-button", label, run);
      button.textContent = label;
      row.append(button);
    }
    panel.append(row);
  }
  return panel;
}
function loadingPanel(rows = 8) {
  const panel = element("section", "ui-skeleton");
  panel.setAttribute("aria-busy", "true");
  panel.setAttribute("aria-label", "加载中");
  for (let index = 0; index < rows; index += 1) panel.append(element("span", ""));
  return panel;
}
function onContextMenu(node, controller, items) {
  node.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    event.stopPropagation();
    let { clientX: x, clientY: y } = event;
    if (!x && !y) {
      const rect = node.getBoundingClientRect();
      x = rect.left + 24;
      y = rect.bottom;
    }
    controller.showMenu(x, y, items());
  });
}

// frontend-src/header-view.js
function renderTabs(controller, strip) {
  const { state } = controller;
  strip.hidden = state.tabs.length === 0;
  strip.replaceChildren(...state.tabs.map((tab) => {
    const active = tab.path === state.active;
    const item = element("div", `tab${active ? " is-active" : ""}${tab.pinned ? "" : " is-preview"}`);
    const main = actionButton("tab-main", `页签 ${tab.name}`, () => controller.activate(tab.path));
    main.setAttribute("role", "tab");
    main.setAttribute("aria-selected", String(active));
    main.title = tab.path;
    main.append(fileIcon(tab.name), element("span", "", tab.name));
    main.addEventListener("dblclick", () => void controller.openFile(tab.path, { pin: true }));
    item.addEventListener("auxclick", (event) => {
      if (event.button === 1) controller.closeTabs([tab.path]);
    });
    item.append(main, iconButton("tab-close", `关闭 ${tab.name}`, "close", () => controller.closeTabs([tab.path]), 12));
    onContextMenu(item, controller, () => tabMenu(controller, tab.path));
    return item;
  }));
  strip.querySelector(".tab.is-active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function crumb(controller, label, path, { last = false, root = false } = {}) {
  const button = actionButton(`crumb${last ? " is-last" : ""}`, `定位 ${label}`, () => {
    if (root) void controller.reveal("");
    else void controller.reveal(path, { expand: !last });
  });
  button.textContent = label;
  button.title = path || controller.state.folderPath;
  onContextMenu(button, controller, () => root ? rootMenu(controller) : entryMenu(controller, { path, isDirectory: !last }));
  return button;
}
function openControl(controller, path) {
  const group = element("div", "open-control");
  const opener = controller.preferredOpener(path);
  const main = actionButton("ui-button open-main", opener.label, () => void controller.openWith(path, opener.id));
  main.title = opener.label;
  main.append(icon(opener.icon, 14), element("span", "", "打开"));
  const more = iconButton("open-more", "选择打开方式", "chevronDown", () => {
    const rect = group.getBoundingClientRect();
    controller.showMenu(rect.right, rect.bottom + 4, openMenu(controller, path));
  }, 14);
  group.append(main, more);
  return group;
}
function renderBar(controller, bar) {
  const { state } = controller;
  const path = state.active;
  const crumbs = element("nav", "crumbs");
  crumbs.setAttribute("aria-label", "路径");
  const inner = element("div", "crumbs-inner");
  inner.append(crumb(controller, controller.rootName(), "", { root: true, last: !path }));
  if (path) {
    const parents = ancestors(path);
    for (const directory of parents) inner.append(element("span", "crumb-separator", "/"), crumb(controller, baseName(directory), directory));
    inner.append(element("span", "crumb-separator", "/"), crumb(controller, baseName(path), path, { last: true }));
  }
  crumbs.append(inner);
  const actions = element("div", "bar-actions");
  if (path) {
    if (previewKind(baseName(path)) === "markdown") {
      const source = state.sources.has(path);
      const toggle = iconButton("bar-action", source ? "查看渲染效果" : "查看源码", source ? "eye" : "code", () => controller.toggleSource(path));
      actions.append(toggle);
    }
    const add = iconButton("bar-action", "添加到会话", "at", () => void controller.addPath(path, false));
    add.disabled = !controller.composerWritable;
    if (add.disabled) add.title = "当前会话不可编辑";
    actions.append(
      add,
      iconButton("bar-action", "复制路径", "copy", () => void controller.copyPath(path)),
      iconButton("bar-action", "在文件中查找", "search", () => controller.openFind()),
      openControl(controller, path)
    );
  }
  const tree = iconButton("bar-action tree-toggle", "显示或隐藏文件树", "tree", () => controller.toggleTree());
  actions.append(tree);
  bar.replaceChildren(crumbs, actions);
  crumbs.scrollLeft = crumbs.scrollWidth;
}

// frontend-src/overlay-view.js
var MARGIN = 8;
function menuNode(controller, menu) {
  const backdrop = element("div", "menu-backdrop");
  backdrop.addEventListener("pointerdown", (event) => {
    if (event.target === backdrop) controller.closeMenu();
  });
  backdrop.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    controller.closeMenu();
  });
  const node = element("div", "menu");
  node.setAttribute("role", "menu");
  for (const item of menu.items) {
    if (item === "-") {
      node.append(element("hr", ""));
      continue;
    }
    const button = actionButton(`menu-item${item.danger ? " is-danger" : ""}`, item.label, () => {
      controller.closeMenu({ restoreFocus: true });
      item.run();
    });
    button.setAttribute("role", "menuitem");
    button.disabled = item.disabled === true;
    const glyph = element("span", "menu-icon");
    if (item.icon) glyph.append(icon(item.icon, 14));
    button.append(glyph, element("span", "menu-label", item.label));
    if (item.hint) button.append(element("kbd", "", item.hint));
    node.append(button);
  }
  node.addEventListener("keydown", (event) => {
    const items = [...node.querySelectorAll("button:not(:disabled)")];
    const at = items.indexOf(document.activeElement);
    const steps = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 };
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      controller.closeMenu({ restoreFocus: true });
    } else if (event.key in steps) {
      event.preventDefault();
      items[(steps[event.key] + items.length) % items.length]?.focus();
    }
  });
  backdrop.append(node);
  queueMicrotask(() => {
    if (!node.isConnected) return;
    const { width, height } = node.getBoundingClientRect();
    const left = menu.x + width > innerWidth - MARGIN ? Math.max(MARGIN, menu.x - width) : menu.x;
    const top = menu.y + height > innerHeight - MARGIN ? Math.max(MARGIN, innerHeight - height - MARGIN) : menu.y;
    node.style.left = `${left}px`;
    node.style.top = `${top}px`;
    node.classList.add("is-placed");
    node.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
  });
  return backdrop;
}
function confirmNode(controller, pending) {
  const backdrop = element("div", "dialog-backdrop");
  const dialog = element("div", "dialog");
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", pending.title);
  const footer = element("footer", "");
  const cancel = actionButton("ui-button", "取消", () => controller.closeConfirm(false));
  cancel.textContent = "取消";
  const accept = actionButton("ui-button is-danger", pending.action, () => controller.closeConfirm(true));
  accept.textContent = pending.action;
  footer.append(cancel, accept);
  dialog.append(element("strong", "", pending.title), element("p", "", pending.detail), footer);
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") controller.closeConfirm(false);
  });
  backdrop.append(dialog);
  queueMicrotask(() => {
    if (cancel.isConnected) cancel.focus();
  });
  return backdrop;
}
function createOverlay(controller) {
  const layer = element("div", "overlay");
  let menuShown = null;
  let menu = null;
  let confirmShown = null;
  let dialog = null;
  const toast = element("div", "ui-toast");
  toast.setAttribute("aria-live", "polite");
  toast.setAttribute("role", "status");
  layer.append(toast);
  return {
    node: layer,
    render() {
      const { state } = controller;
      if (state.menu !== menuShown) {
        menu?.remove();
        menuShown = state.menu;
        menu = menuShown?.items.length ? menuNode(controller, menuShown) : null;
        if (menu) layer.append(menu);
      }
      if (state.confirm !== confirmShown) {
        dialog?.remove();
        confirmShown = state.confirm;
        dialog = confirmShown ? confirmNode(controller, confirmShown) : null;
        if (dialog) layer.append(dialog);
      }
      toast.hidden = !state.toast;
      toast.classList.toggle("is-error", state.toast?.isError === true);
      toast.replaceChildren(...state.toast ? [icon(state.toast.isError ? "alert" : "check", 16), element("span", "", state.toast.message)] : []);
    }
  };
}

// frontend-src/highlight.js
var MAX_HIGHLIGHT_LENGTH = 2e3;
var KEYWORDS = "abstract as async await break case catch chan class const continue def default defer del do elif else enum export extends false final finally fn for from func function go if impl implements import in interface is let match mod mut new nil none null package private protected pub public raise return select self static struct super switch this throw true try type typeof undefined use var void while with yield";
var SLASH = "c cc cpp cs css go h hpp java js jsx kt mjs cjs php rs scala scss swift ts tsx";
var HASH = "bash cfg conf dockerfile env ini makefile mk pl py rb sh tf toml yaml yml zsh";
var DASH = "lua sql";
var STRING = "\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`[^`]*`";
var NUMBER = "\\b(?:0[xX][\\da-fA-F]+|\\d+(?:\\.\\d+)?)\\b";
var WORD = `\\b(?:${KEYWORDS.split(" ").join("|")})\\b`;
function grammar(comment) {
  return new RegExp(`(${comment})|(${STRING})|(${NUMBER})|(${WORD})`, "g");
}
var grammars = /* @__PURE__ */ new Map();
for (const name of SLASH.split(" ")) grammars.set(name, grammar("//.*$|/\\*.*?\\*/"));
for (const name of HASH.split(" ")) grammars.set(name, grammar("#.*$"));
for (const name of DASH.split(" ")) grammars.set(name, grammar("--.*$"));
grammars.set("json", grammar("(?!)"));
var CLASSES = ["tok-comment", "tok-string", "tok-number", "tok-keyword"];
function grammarFor(fileName) {
  const name = fileName.toLowerCase();
  const extension2 = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : name;
  return grammars.get(extension2) ?? null;
}
function tokens(line, pattern) {
  if (!pattern || line.length > MAX_HIGHLIGHT_LENGTH) return [[line, ""]];
  const parts = [];
  let last = 0;
  pattern.lastIndex = 0;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    if (!match[0]) {
      pattern.lastIndex += 1;
      continue;
    }
    if (match.index > last) parts.push([line.slice(last, match.index), ""]);
    parts.push([match[0], CLASSES[match.slice(1).findIndex((group) => group !== void 0)]]);
    last = match.index + match[0].length;
  }
  if (last < line.length) parts.push([line.slice(last), ""]);
  return parts;
}
function highlightInto(target, line, pattern) {
  for (const [text2, className] of tokens(line, pattern)) {
    if (!className) target.append(text2);
    else {
      const span = document.createElement("span");
      span.className = className;
      span.textContent = text2;
      target.append(span);
    }
  }
}

// frontend-src/markdown.js
var FENCE = /^\s{0,3}(```+|~~~+)\s*([\w+#.-]*)/;
var HEADING = /^(#{1,6})\s+(.*)$/;
var RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
var LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
var QUOTE = /^\s{0,3}>\s?(.*)$/;
var TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
var INLINE = /(`+)([\s\S]*?)\1|!\[([^\[\]]*)\]\(\s*(?!\s)<?([^)\s>]*)(?:[\s>][^)]*)?\)|\[((?:[^\[\]\\]|\\.)*)\]\(\s*(?!\s)<?([^)\s>]*)(?:[\s>][^)]*)?\)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|\*([^*\s][^*]*?)\*|\b_([^_]+?)_\b|(https?:\/\/[^\s<>()"'`，。；）]+)|\\([\\`*_{}[\]()#+\-.!|>~])/g;
var MAX_DEPTH = 8;
var MAX_PARSED_LINE = 4e3;
var FENCE_LANGUAGES = { bash: "sh", shell: "sh", console: "sh", python: "py", javascript: "js", typescript: "ts", golang: "go", yml: "yaml" };
var parse = (pattern, line) => line.length > MAX_PARSED_LINE ? null : pattern.exec(line);
function headingText(body) {
  const text2 = body.trimEnd();
  let end = text2.length;
  while (end && text2[end - 1] === "#") end -= 1;
  return end && !/\s/.test(text2[end - 1]) ? text2 : text2.slice(0, end).trimEnd();
}
function inline(target, text2, hooks, depth = 0) {
  if (text2.length > MAX_PARSED_LINE) {
    target.append(text2);
    return;
  }
  let last = 0;
  const pattern = new RegExp(INLINE.source, "g");
  for (let match = pattern.exec(text2); match; match = pattern.exec(text2)) {
    if (match.index > last) target.append(text2.slice(last, match.index));
    last = pattern.lastIndex;
    const [all, tick, code, alt, imageSource, label, href, strong, strong2, strike, emphasis, emphasis2, url, escaped] = match;
    const nested = (name, body, className) => {
      const node = element(name, className);
      if (depth < MAX_DEPTH) inline(node, body, hooks, depth + 1);
      else node.textContent = body;
      target.append(node);
    };
    if (tick !== void 0) target.append(element("code", "md-code", code.trim() || code));
    else if (imageSource !== void 0) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(imageSource)) target.append(element("span", "md-missing", alt || imageSource));
      else {
        const image = element("img", "md-image");
        image.alt = alt;
        target.append(image);
        hooks.image(imageSource, image);
      }
    } else if (href !== void 0 || url !== void 0) {
      const destination = href ?? url;
      const link = element("button", "md-link");
      link.type = "button";
      link.title = destination;
      if (label !== void 0 && depth < MAX_DEPTH) inline(link, label, hooks, depth + 1);
      else link.textContent = label ?? destination;
      link.addEventListener("click", () => hooks.link(destination));
      target.append(link);
    } else if (strong ?? strong2) nested("strong", strong ?? strong2);
    else if (strike !== void 0) nested("del", strike);
    else if (emphasis ?? emphasis2) nested("em", emphasis ?? emphasis2);
    else if (escaped !== void 0) target.append(escaped);
    else target.append(all);
  }
  if (last < text2.length) target.append(text2.slice(last));
}
function cells(line) {
  return line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((cell) => cell.trim());
}
function startsBlock(line, next) {
  return [FENCE, HEADING, RULE, LIST_ITEM, QUOTE].some((pattern) => parse(pattern, line)) || line.includes("|") && next !== void 0 && next.includes("-") && Boolean(parse(TABLE_DIVIDER, next));
}
function codeBlock(language, lines) {
  const pre = element("pre", "md-pre");
  const code = element("code", "");
  const name = language.toLowerCase();
  const grammar2 = name ? grammarFor(`x.${FENCE_LANGUAGES[name] ?? name}`) : null;
  lines.forEach((line, index) => {
    if (index) code.append("\n");
    highlightInto(code, line, grammar2);
  });
  pre.append(code);
  return pre;
}
function list(lines, index, indent, hooks, depth) {
  const first = parse(LIST_ITEM, lines[index]);
  const ordered = /\d/.test(first[2]);
  const node = element(ordered ? "ol" : "ul");
  if (ordered) node.start = Number.parseInt(first[2], 10);
  let item = null;
  while (index < lines.length) {
    const entry = parse(LIST_ITEM, lines[index]);
    if (entry && entry[1].length === indent) {
      if (/\d/.test(entry[2]) !== ordered) break;
      item = element("li");
      let body = entry[3];
      const task = /^\[([ xX])\]\s+/.exec(body);
      if (task) {
        const box = element("input");
        box.type = "checkbox";
        box.disabled = true;
        box.checked = task[1] !== " ";
        item.classList.add("md-task");
        item.append(box);
        body = body.slice(task[0].length);
      }
      inline(item, body, hooks);
      node.append(item);
      index += 1;
    } else if (entry && entry[1].length > indent && item && depth < MAX_DEPTH) {
      const child = list(lines, index, entry[1].length, hooks, depth + 1);
      item.append(child.node);
      index = child.index;
    } else if (!entry && item && lines[index].trim() && lines[index].search(/\S/) > indent) {
      const fence = parse(FENCE, lines[index].trim());
      if (fence) {
        const body = [];
        const pad = lines[index].search(/\S/);
        for (index += 1; index < lines.length && !lines[index].trim().startsWith(fence[1]); index += 1) body.push(lines[index].slice(pad));
        index += 1;
        item.append(codeBlock(fence[2], body));
      } else {
        item.append(" ");
        inline(item, lines[index].trim(), hooks);
        index += 1;
      }
    } else if (!lines[index].trim() && parse(LIST_ITEM, lines[index + 1] ?? "")?.[1].length >= indent) {
      index += 1;
    } else break;
  }
  return { node, index };
}
function blocks(target, lines, hooks, depth) {
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const fence = parse(FENCE, line);
    const heading = parse(HEADING, line);
    if (fence) {
      const body = [];
      for (index += 1; index < lines.length && !lines[index].trim().startsWith(fence[1]); index += 1) body.push(lines[index]);
      index += 1;
      target.append(codeBlock(fence[2], body));
    } else if (heading) {
      const node = element(`h${heading[1].length}`);
      inline(node, headingText(heading[2]), hooks);
      target.append(node);
      index += 1;
    } else if (parse(RULE, line)) {
      target.append(element("hr"));
      index += 1;
    } else if (parse(QUOTE, line) && depth < MAX_DEPTH) {
      const body = [];
      for (let quoted = parse(QUOTE, line); quoted; quoted = parse(QUOTE, lines[index] ?? "")) {
        body.push(quoted[1]);
        index += 1;
      }
      const quote = element("blockquote");
      blocks(quote, body, hooks, depth + 1);
      target.append(quote);
    } else if (parse(LIST_ITEM, line)) {
      const result = list(lines, index, parse(LIST_ITEM, line)[1].length, hooks, depth);
      target.append(result.node);
      index = result.index;
    } else if (line.includes("|") && (lines[index + 1] ?? "").includes("-") && parse(TABLE_DIVIDER, lines[index + 1])) {
      const table = element("table");
      const head = element("tr");
      for (const cell of cells(line)) {
        const th = element("th");
        inline(th, cell, hooks);
        head.append(th);
      }
      table.append(head);
      for (index += 2; index < lines.length && lines[index].includes("|") && lines[index].trim(); index += 1) {
        const row = element("tr");
        for (const cell of cells(lines[index])) {
          const td = element("td");
          inline(td, cell.replaceAll("\\|", "|"), hooks);
          row.append(td);
        }
        table.append(row);
      }
      const scroll = element("div", "md-table");
      scroll.append(table);
      target.append(scroll);
    } else {
      const paragraph = element("p");
      const body = [line];
      for (index += 1; index < lines.length && lines[index].trim() && !startsBlock(lines[index], lines[index + 1]); index += 1) body.push(lines[index]);
      body.forEach((text2, position) => {
        inline(paragraph, text2.trim(), hooks);
        if (position < body.length - 1) paragraph.append(/\s{2}$|\\$/.test(text2) ? element("br") : " ");
      });
      target.append(paragraph);
    }
  }
}
function renderMarkdown(content, hooks) {
  const article = element("article", "markdown");
  blocks(article, content.split(/\r?\n/), hooks, 0);
  return article;
}
function resolveRelative(fromDirectory, target) {
  let path = target.split(/[?#]/)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (!path) return null;
  const parts = path.startsWith("/") || !fromDirectory ? [] : fromDirectory.split("/");
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join("/") || null;
}

// frontend-src/preview-view.js
function commentEditor(controller, lineNumber, code) {
  const editor = element("form", "line-comment");
  const heading = element("div", "line-comment-heading");
  heading.append(icon("message"), element("strong", "", "本地评论"), element("small", "", `对第 ${lineNumber} 行发表评论`));
  const input = document.createElement("textarea");
  input.dataset.commentInput = "";
  input.setAttribute("aria-label", "评论");
  input.placeholder = "输入给 Agent 的评论…";
  input.value = controller.state.comment;
  const footer = element("footer", "line-comment-footer");
  const cancel = actionButton("ui-button", "取消评论", () => controller.cancelComment());
  cancel.textContent = "取消";
  const submit = actionButton("ui-button is-primary line-comment-submit", "添加到对话框", () => void controller.submitComment(lineNumber, code));
  submit.disabled = !controller.composerWritable || controller.state.submittingComment || !input.value.trim();
  if (controller.state.submittingComment) submit.setAttribute("aria-busy", "true");
  submit.textContent = "添加到对话框";
  input.addEventListener("input", () => {
    controller.state.comment = input.value;
    submit.disabled = !controller.composerWritable || !input.value.trim();
  });
  input.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void controller.submitComment(lineNumber, code);
    } else if (event.key === "Escape") controller.cancelComment();
  });
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    void controller.submitComment(lineNumber, code);
  });
  const hint = element("kbd", "", /mac/i.test(navigator.platform) ? "⌘ Enter 提交" : "Ctrl Enter 提交");
  hint.setAttribute("aria-hidden", "true");
  footer.append(hint, cancel, submit);
  editor.append(heading, input, footer);
  queueMicrotask(() => {
    if (input.isConnected) input.focus();
  });
  return editor;
}
function truncatedNotice() {
  return element("p", "code-truncated", `文件行数较多，仅显示前 ${MAX_PREVIEW_LINES.toLocaleString()} 行`);
}
function codeView(controller, path, content) {
  const { state } = controller;
  const table = element("div", `code${state.wrap ? " is-wrapped" : ""}`);
  table.setAttribute("aria-label", `${baseName(path)} 文件内容`);
  table.setAttribute("role", "table");
  const preview = previewLines(content);
  const pattern = grammarFor(baseName(path));
  table.style.setProperty("--line-digits", String(String(preview.lines.length).length));
  preview.lines.forEach((code, index) => {
    const lineNumber = index + 1;
    const line = element("div", `code-line${state.commentLine === lineNumber ? " is-commenting" : ""}`);
    line.setAttribute("role", "row");
    const trigger = actionButton("line-comment-trigger", `评论第 ${lineNumber} 行`, () => controller.startComment(lineNumber));
    trigger.disabled = !controller.composerWritable;
    trigger.append(icon("plus", 12));
    const text2 = element("code", "");
    if (code) highlightInto(text2, code, pattern);
    else text2.textContent = " ";
    line.append(trigger, element("span", "line-number", String(lineNumber)), text2);
    if (state.commentLine === lineNumber) line.append(commentEditor(controller, lineNumber, code));
    table.append(line);
  });
  if (preview.truncated) table.append(truncatedNotice());
  return table;
}
function markdownView(controller, path, content) {
  const directory = parentPath(path);
  const preview = previewLines(content);
  const article = renderMarkdown(preview.lines.join("\n"), {
    link(destination) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(destination)) {
        void controller.copy(destination, "链接");
        return;
      }
      const target = resolveRelative(directory, destination);
      if (target) void controller.openFile(target, { pin: true });
    },
    image(source, node) {
      const target = resolveRelative(directory, source);
      if (!target) return;
      controller.api.readImage(target).then(
        (image) => {
          node.src = `data:${image.mimeType};base64,${image.data}`;
        },
        () => {
          node.replaceWith(element("span", "md-missing", node.alt || source));
        }
      );
    }
  });
  if (preview.truncated) article.append(truncatedNotice());
  return article;
}
function imageView(path, source) {
  const view = element("div", "image-view");
  const image = element("img", "");
  image.alt = baseName(path);
  const size = element("small", "");
  image.addEventListener("load", () => {
    size.textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
  });
  image.src = source;
  view.append(image, size);
  return view;
}
function failedView(controller, path, message) {
  const preferred = controller.preferredOpener(path);
  const openers = controller.openersFor(path, false).filter((item) => item.id === preferred.id || item.id === "reveal");
  return emptyPanel("无法预览这个文件", {
    iconName: "file",
    detail: message,
    actions: [
      ["重试", () => void controller.loadDocument(path)],
      ...openers.map((opener) => [opener.label, () => void controller.openWith(path, opener.id)])
    ]
  });
}
function markMatches(root, query) {
  const needle = query.toLowerCase();
  const marks = [];
  if (!needle) return marks;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement.closest(".line-number, .line-comment, .code-truncated") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (let node of nodes) {
    let at = node.data.toLowerCase().indexOf(needle);
    while (at >= 0 && marks.length < 2e3) {
      const match = node.splitText(at);
      node = match.splitText(needle.length);
      const mark = element("mark", "find-match");
      match.replaceWith(mark);
      mark.append(match);
      marks.push(mark);
      at = node.data.toLowerCase().indexOf(needle);
    }
  }
  return marks;
}
function unmark(root) {
  for (const mark of root.querySelectorAll("mark.find-match")) mark.replaceWith(mark.textContent);
  root.normalize();
}
function findBar(controller, body) {
  const find = controller.state.find;
  const bar = element("div", "find-bar");
  const input = element("input", "");
  input.type = "search";
  input.placeholder = "在文件中查找";
  input.setAttribute("aria-label", "在文件中查找");
  input.value = find.query;
  const count = element("small", "");
  let marks = [];
  const show = (index) => {
    marks[find.index]?.classList.remove("is-current");
    find.index = marks.length ? (index + marks.length) % marks.length : 0;
    marks[find.index]?.classList.add("is-current");
    marks[find.index]?.scrollIntoView({ block: "center", inline: "nearest" });
    count.textContent = find.query ? `${marks.length ? find.index + 1 : 0}/${marks.length}` : "";
  };
  const search = () => {
    unmark(body);
    marks = markMatches(body, find.query);
    show(find.index);
  };
  input.addEventListener("input", () => {
    find.query = input.value;
    find.index = 0;
    search();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") controller.closeFind();
    else if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      show(find.index + (event.shiftKey ? -1 : 1));
    }
  });
  bar.append(
    icon("search", 14),
    input,
    count,
    iconButton("find-action", "上一个", "chevronUp", () => show(find.index - 1), 14),
    iconButton("find-action", "下一个", "chevronDown", () => show(find.index + 1), 14),
    iconButton("find-action", "关闭查找", "close", () => controller.closeFind(), 14)
  );
  queueMicrotask(search);
  return bar;
}
function createPreview(controller) {
  const pane = element("main", "preview-pane");
  const body = element("div", "preview-body");
  const scroll = /* @__PURE__ */ new Map();
  let shown = "";
  body.tabIndex = -1;
  body.addEventListener("contextmenu", (event) => {
    if (event.target.closest("textarea, input")) event.stopImmediatePropagation();
  }, true);
  onContextMenu(body, controller, () => {
    const path = controller.state.active;
    return path ? previewMenu(controller, path, String(window.getSelection() ?? "")) : [];
  });
  pane.append(body);
  function content(path, doc) {
    if (!doc || doc.loading) return loadingPanel();
    if (doc.error) return failedView(controller, path, doc.error);
    if (doc.kind === "image") return imageView(path, doc.source);
    if (doc.kind === "markdown" && !controller.state.sources.has(path)) return markdownView(controller, path, doc.content);
    if (!doc.content && extension(path) !== "") return emptyPanel("空文件", { iconName: "file" });
    return codeView(controller, path, doc.content);
  }
  return {
    node: pane,
    rememberScroll(path) {
      if (path && path === shown) scroll.set(path, body.scrollTop);
    },
    focusFind() {
      queueMicrotask(() => pane.querySelector(".find-bar input")?.select());
    },
    render() {
      const { state } = controller;
      const path = state.active;
      const top = path === shown ? body.scrollTop : scroll.get(path) ?? 0;
      shown = path;
      body.replaceChildren(path ? content(path, state.documents.get(path)) : emptyPanel("选择一个文件", { iconName: "file", detail: "在右侧文件树里点一个文件查看内容" }));
      body.scrollTop = top;
      pane.querySelector(".find-bar")?.remove();
      if (path && state.find) pane.prepend(findBar(controller, body));
    }
  };
}

// frontend-src/theme.js
var themeStyles = `
:root {
  --d-canvas: #f7f7f8; --d-surface: #ffffff; --d-subtle: #f0f0f2; --d-hover: #eaeaed;
  --d-text: #18181b; --d-muted: #62626b; --d-border: #dcdce1; --d-accent: #0169cc;
  --d-danger: #b42318; --d-success: #187344; --d-warning: #8a5700;
}
@media (prefers-color-scheme: dark) {
  :root {
    --d-canvas: #111113; --d-surface: #19191c; --d-subtle: #232327; --d-hover: #2d2d33;
    --d-text: #f4f4f5; --d-muted: #a1a1aa; --d-border: #35353c; --d-accent: #0169cc;
    --d-danger: #ff938a; --d-success: #7ad6a0; --d-warning: #e9bd70;
  }
}
:root {
  --ui-canvas: var(--xsec-window-background, var(--d-canvas));
  --ui-surface: var(--xsec-content-surface, var(--d-surface));
  --ui-subtle: var(--xsec-bg-subtle, var(--d-subtle));
  --ui-hover: var(--xsec-bg-hover, var(--d-hover));
  --ui-text: var(--xsec-text-primary, var(--d-text));
  --ui-muted: var(--xsec-text-secondary, var(--d-muted));
  --ui-border: var(--xsec-border-default, var(--d-border));
  --ui-hairline: var(--xsec-border-subtle, var(--d-border));
  /* 文字和图标用强调色；它与焦点环同值。 */
  --ui-accent: var(--xsec-accent, var(--d-accent));
  /* 实心底（主操作、行内评论按钮）用 text-accent，底上的文字用 on-accent。 */
  --ui-accent-fill: var(--xsec-text-accent, var(--d-accent));
  --ui-on-accent: var(--xsec-on-accent, #ffffff);
  --ui-focus: var(--xsec-focus, var(--ui-accent));
  --ui-danger: var(--xsec-status-error, var(--d-danger));
  --ui-success: var(--xsec-status-success, var(--d-success));
  --ui-warning: var(--xsec-status-warning, var(--d-warning));
  --ui-radius: var(--xsec-radius-md, 8px);
  --ui-radius-panel: var(--xsec-radius-lg, 12px);
  /* 字号跟随 Desktop 的字体缩放；其余字号按 14px 基准的比例推出，默认外观不变。 */
  --ui-font-size: calc(var(--xsec-font-size-base, 14px) * var(--xsec-font-scale, 1));
  --ui-font-xs: calc(var(--ui-font-size) * 11 / 14);
  --ui-font-sm: calc(var(--ui-font-size) * 12 / 14);
  --ui-font-code: calc(var(--ui-font-size) * 13 / 14);
  --ui-line-code: calc(var(--ui-font-size) * 20 / 14);
  --ui-shadow: 0 8px 24px rgba(0, 0, 0, .12), 0 1px 2px rgba(0, 0, 0, .08);
  --ui-font: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif;
  --ui-mono: ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Liberation Mono", monospace;
  --ui-ease: cubic-bezier(.2, 0, 0, 1);
  /* 派生色的普通值：旧 WebView 用这一组，@supports 通过时由下面的块覆盖。 */
  --ui-accent-soft: var(--ui-hover);
  --ui-accent-hover: var(--ui-accent-fill);
  --ui-danger-soft: var(--ui-subtle);
  --ui-faint: var(--ui-muted);
  --ui-pressed: var(--ui-hover);
  --ui-row-hover: var(--ui-subtle);
  --ui-selection: var(--ui-hover);
  --ui-scrollbar: var(--ui-border);
  background: var(--ui-surface);
  color: var(--ui-text);
  font-family: var(--ui-font);
  font-size: var(--ui-font-size);
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
@supports (color: color-mix(in srgb, red 50%, blue)) {
  :root {
    --ui-accent-soft: color-mix(in srgb, var(--ui-accent) 14%, transparent);
    --ui-accent-hover: color-mix(in srgb, var(--ui-accent-fill) 88%, var(--ui-text));
    --ui-danger-soft: color-mix(in srgb, var(--ui-danger) 12%, transparent);
    --ui-faint: color-mix(in srgb, var(--ui-muted) 72%, var(--ui-surface));
    --ui-pressed: color-mix(in srgb, var(--ui-hover) 80%, var(--ui-text));
    --ui-row-hover: color-mix(in srgb, var(--ui-hover) 60%, transparent);
    --ui-selection: color-mix(in srgb, var(--ui-accent) 28%, transparent);
    --ui-scrollbar: color-mix(in srgb, var(--ui-muted) 40%, transparent);
  }
}
*, *::before, *::after { box-sizing: border-box; }
html, body, [data-xsec-plugin-root] { min-width: 0; min-height: 100%; margin: 0; }
button, textarea, input { font: inherit; color: inherit; }
button { -webkit-tap-highlight-color: transparent; }
:focus-visible { outline: 2px solid var(--ui-focus); outline-offset: 1px; }
::selection { background: var(--ui-selection); }
* { scrollbar-width: thin; scrollbar-color: var(--ui-scrollbar) transparent; }

/* 按钮：默认灰底，主操作用强调色实心，图标按钮透明底。高度 32，与 Desktop 的紧凑密度一致。 */
.ui-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 32px; padding: 0 12px; border: 0; border-radius: var(--ui-radius);
  background: var(--ui-subtle); color: var(--ui-text); font-weight: 500; white-space: nowrap; cursor: pointer;
  transition: background-color .12s var(--ui-ease), color .12s var(--ui-ease), opacity .12s var(--ui-ease);
}
.ui-button:hover:not(:disabled) { background: var(--ui-hover); }
.ui-button:active:not(:disabled) { background: var(--ui-pressed); }
.ui-button:disabled { cursor: not-allowed; opacity: .45; }
.ui-button.is-primary { background: var(--ui-accent-fill); color: var(--ui-on-accent); }
.ui-button.is-primary:hover:not(:disabled) { background: var(--ui-accent-hover); }
.ui-button.is-ghost { background: transparent; color: var(--ui-muted); }
.ui-button.is-ghost:hover:not(:disabled) { background: var(--ui-hover); color: var(--ui-text); }
.ui-button.is-icon { width: 32px; padding: 0; }
.ui-button[aria-busy="true"] svg { animation: ui-spin .9s linear infinite; }
.ui-button svg { flex: 0 0 auto; }

/* 提示条只用于错误；成功的确认用底部的状态气泡。 */
.ui-notice {
  display: flex; align-items: flex-start; gap: 8px; margin: 8px 12px 0; padding: 8px 12px;
  border-radius: var(--ui-radius); background: var(--ui-danger-soft); color: var(--ui-danger); overflow-wrap: anywhere;
}
.ui-notice svg { flex: 0 0 auto; margin-top: 2px; }
.ui-notice span { flex: 1; min-width: 0; }
.ui-notice .ui-button { height: 26px; padding: 0 8px; font-size: var(--ui-font-sm); margin: -2px 0; background: transparent; color: inherit; box-shadow: inset 0 0 0 1px currentColor; }
.ui-toast {
  position: fixed; left: 50%; bottom: 16px; z-index: 5; transform: translateX(-50%);
  display: flex; align-items: center; gap: 8px; max-width: calc(100% - 32px); padding: 7px 12px 7px 10px;
  border: 1px solid var(--ui-hairline); border-radius: 999px; background: var(--ui-surface); color: var(--ui-text);
  box-shadow: var(--ui-shadow); animation: ui-rise .2s var(--ui-ease);
}
.ui-toast svg { flex: 0 0 auto; color: var(--ui-success); }
.ui-toast span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ⓘ：悬停、键盘聚焦或点按时展开说明。 */
.ui-info {
  position: relative; display: grid; flex: 0 0 auto; width: 24px; height: 24px; place-items: center; padding: 0; border: 0;
  border-radius: 50%; background: transparent; color: var(--ui-muted); cursor: help;
}
.ui-info:hover, .ui-info[aria-expanded="true"] { background: var(--ui-hover); color: var(--ui-text); }
.ui-info-tip {
  display: none; position: absolute; top: calc(100% + 6px); left: 0; z-index: 6; width: max-content; max-width: min(240px, 70vw);
  padding: 6px 10px; border: 1px solid var(--ui-hairline); border-radius: var(--ui-radius); background: var(--ui-surface);
  color: var(--ui-text); box-shadow: var(--ui-shadow); font-size: var(--ui-font-sm); font-weight: 400; line-height: 1.5; text-align: left; white-space: normal;
}
.ui-info:hover .ui-info-tip, .ui-info:focus-visible .ui-info-tip, .ui-info[aria-expanded="true"] .ui-info-tip { display: block; }

.ui-empty { display: grid; justify-items: center; align-content: center; gap: 10px; min-height: 220px; padding: 32px 24px; color: var(--ui-muted); text-align: center; }
.ui-empty-mark { display: grid; width: 40px; height: 40px; place-items: center; border-radius: var(--ui-radius-panel); background: var(--ui-subtle); color: var(--ui-muted); }
.ui-empty strong { color: var(--ui-text); font-size: var(--ui-font-size); font-weight: 600; }
.ui-empty.is-error .ui-empty-mark { background: var(--ui-danger-soft); color: var(--ui-danger); }
.ui-empty p { max-width: 320px; margin: 0; overflow-wrap: anywhere; }

.ui-skeleton { display: grid; gap: 10px; padding: 12px 16px; }
.ui-skeleton span {
  display: block; height: 14px; border-radius: 4px;
  background: linear-gradient(90deg, var(--ui-subtle) 25%, var(--ui-hover) 50%, var(--ui-subtle) 75%) 0 0 / 200% 100%;
  animation: ui-shimmer 1.4s linear infinite;
}
.ui-skeleton span:nth-child(3n + 1) { width: 62%; }
.ui-skeleton span:nth-child(3n + 2) { width: 84%; }
.ui-skeleton span:nth-child(3n) { width: 46%; }

@keyframes ui-spin { to { transform: rotate(360deg); } }
@keyframes ui-shimmer { to { background-position: -200% 0; } }
@keyframes ui-rise { from { opacity: 0; transform: translate(-50%, 6px); } }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
`;

// frontend-src/styles.js
var styles = `${themeStyles}
html, body, [data-xsec-plugin-root] { height: 100%; }
body { overflow: hidden; }
[hidden] { display: none !important; }
.ui-button.is-danger { background: var(--ui-danger); color: var(--ui-surface); }
.ui-button.is-danger:hover:not(:disabled) { background: var(--ui-danger); opacity: .9; }
.ui-empty-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.ui-toast.is-error { border-radius: var(--ui-radius-panel); }
.ui-toast.is-error svg { color: var(--ui-danger); }
.ui-toast.is-error span { white-space: normal; overflow-wrap: anywhere; }

.pf { position: relative; display: flex; flex-direction: column; height: 100vh; overflow: hidden; background: var(--ui-surface); }
.pf > .ui-empty { flex: 1; }

/* 页签 */
.tabs { display: flex; flex: 0 0 auto; gap: 4px; overflow-x: auto; padding: 6px 8px; border-bottom: 1px solid var(--ui-hairline); scrollbar-width: none; }
.tabs::-webkit-scrollbar { display: none; }
.tab { display: flex; flex: 0 0 auto; align-items: center; max-width: 220px; height: 28px; padding-right: 4px; border-radius: var(--ui-radius); color: var(--ui-muted); }
.tab:hover { background: var(--ui-hover); }
.tab.is-active { background: var(--ui-subtle); color: var(--ui-text); }
.tab-main { display: flex; min-width: 0; height: 100%; align-items: center; gap: 6px; padding: 0 4px 0 8px; border: 0; background: transparent; color: inherit; cursor: pointer; }
.tab-main span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab.is-preview .tab-main span { font-style: italic; }
.tab-close.ui-button { width: 20px; height: 20px; border-radius: 5px; opacity: 0; }
.tab:hover .tab-close, .tab.is-active .tab-close, .tab-close:focus-visible { opacity: 1; }

/* 路径栏：面包屑在左，当前文件的操作在右。 */
.bar { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; height: 44px; padding: 0 8px; border-bottom: 1px solid var(--ui-hairline); }
.crumbs { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.crumbs::-webkit-scrollbar { display: none; }
.crumbs-inner { display: flex; width: max-content; align-items: center; gap: 2px; }
.crumb { max-width: 220px; overflow: hidden; padding: 2px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--ui-muted); cursor: pointer; text-overflow: ellipsis; white-space: nowrap; }
.crumb:hover { background: var(--ui-hover); color: var(--ui-text); }
.crumb.is-last { color: var(--ui-text); font-weight: 600; }
.crumb-separator { color: var(--ui-faint); }
.bar-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 2px; }
.bar-actions .ui-button.is-icon { width: 30px; height: 30px; }
.tree-toggle[aria-pressed="true"] { background: var(--ui-subtle); color: var(--ui-text); }
.open-control { display: flex; align-items: center; margin: 0 2px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius); }
.open-control .ui-button { height: 28px; }
.open-main.ui-button { gap: 5px; padding: 0 8px; background: transparent; border-radius: var(--ui-radius) 0 0 var(--ui-radius); }
.open-control .open-more.ui-button { width: 22px; border-left: 1px solid var(--ui-hairline); border-radius: 0 var(--ui-radius) var(--ui-radius) 0; }

.body { display: flex; flex: 1; min-height: 0; }
.preview-pane { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
.preview-body { flex: 1; min-height: 0; overflow: auto; outline: 0; }
.preview-body > .ui-empty { min-height: 100%; }
.splitter { flex: 0 0 5px; margin: 0 -2px; z-index: 1; cursor: col-resize; background: linear-gradient(90deg, transparent 2px, var(--ui-hairline) 2px 3px, transparent 3px); }
.splitter:hover, .splitter:active { background: var(--ui-accent-soft); }

/* 文件树 */
.tree-pane { display: flex; flex: 0 0 var(--tree-width, 260px); flex-direction: column; min-width: 0; min-height: 0; }
.pf.is-narrow .tree-pane { flex: 1; }
.tree-head { display: flex; flex: 0 0 auto; align-items: center; gap: 2px; padding: 6px 6px 0; }
.tree-title { display: flex; flex: 1; min-width: 0; align-items: center; gap: 8px; height: 30px; padding: 0 6px; border: 0; border-radius: var(--ui-radius); background: transparent; cursor: pointer; text-align: left; }
.tree-title:hover { background: var(--ui-hover); }
.tree-title svg { flex: 0 0 auto; color: var(--ui-muted); }
.tree-title strong { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.tree-action.ui-button { width: 26px; height: 26px; }
.tree-filter { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; margin: 6px 8px; padding: 0 10px; border: 1px solid var(--ui-border); border-radius: 999px; color: var(--ui-muted); }
.tree-filter:focus-within { border-color: var(--ui-accent); }
.tree-filter svg { flex: 0 0 auto; }
.tree-filter input { flex: 1; min-width: 0; height: 28px; border: 0; background: transparent; outline: 0; }
.tree-list { flex: 1; min-height: 0; overflow: auto; padding: 2px 6px 48px; }
.tree-row {
  position: relative; display: flex; width: 100%; height: 28px; align-items: center; gap: 6px;
  padding: 0 8px 0 calc(var(--depth, 0) * 14px + 4px); border: 0; border-radius: var(--ui-radius);
  background: transparent; cursor: pointer; text-align: left;
}
.tree-row::before {
  content: ""; position: absolute; inset: 0 auto 0 10px; width: calc(var(--depth, 0) * 14px);
  background: repeating-linear-gradient(90deg, var(--ui-hairline) 0 1px, transparent 1px 14px); pointer-events: none;
}
.tree-row:hover { background: var(--ui-hover); }
.tree-row.is-active { background: var(--ui-subtle); }
.tree-row:focus-visible { outline-offset: -2px; }
.tree-chevron { display: grid; flex: 0 0 12px; place-items: center; color: var(--ui-faint); }
.tree-chevron.is-open { transform: rotate(90deg); }
.tree-icon { display: grid; flex: 0 0 16px; place-items: center; color: var(--ui-muted); }
.tree-icon.is-directory { color: var(--ui-accent); }
.tree-name { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tree-secondary { flex: 1 1 0; min-width: 0; overflow: hidden; color: var(--ui-muted); font-size: var(--ui-font-sm); text-overflow: ellipsis; white-space: nowrap; }
.tree-row.is-editing { cursor: default; }
.tree-input { flex: 1; min-width: 0; height: 24px; padding: 0 6px; border: 1px solid var(--ui-accent); border-radius: 6px; background: var(--ui-surface); outline: 0; }
.tree-more { margin: 8px 6px; color: var(--ui-muted); font-size: var(--ui-font-sm); }
.tree-list .ui-skeleton { padding: 6px 8px 6px calc(var(--depth, 0) * 14px + 24px); }
.tree-list .ui-notice { margin: 4px 0 4px calc(var(--depth, 0) * 14px); }
.tree-list .ui-empty { min-height: 140px; }

.file-icon { flex: 0 0 auto; color: var(--ui-muted); }
.tone-blue { color: #3b82f6; } .tone-yellow { color: #c28a00; } .tone-green { color: #2f9e5f; } .tone-cyan { color: #0f9db5; }
.tone-orange { color: #e0701b; } .tone-purple { color: #8b5cf6; } .tone-red { color: #e5484d; } .tone-gray { color: var(--ui-muted); }

/* 代码 */
.code { min-height: 100%; padding: 6px 0 48px; font-family: var(--ui-mono); font-size: var(--ui-font-code); line-height: var(--ui-line-code); tab-size: 4; container-type: inline-size; }
.code-line { position: relative; display: grid; min-width: max-content; grid-template-columns: 24px calc(var(--line-digits, 3) * 1ch + 16px) minmax(200px, 1fr); }
.code.is-wrapped .code-line { min-width: 0; grid-template-columns: 24px calc(var(--line-digits, 3) * 1ch + 16px) minmax(0, 1fr); }
.code.is-wrapped .code-line code { white-space: pre-wrap; overflow-wrap: anywhere; }
.code-line:hover { background: var(--ui-row-hover); }
.code-line.is-commenting { background: var(--ui-accent-soft); box-shadow: inset 2px 0 0 var(--ui-accent); }
.code-line code { padding-right: 16px; font: inherit; white-space: pre; }
.line-number { padding: 0 12px 0 4px; color: var(--ui-muted); font-variant-numeric: tabular-nums; text-align: right; user-select: none; }
.line-comment-trigger {
  display: grid; width: 18px; height: 18px; place-items: center; place-self: start end; margin-top: 1px; padding: 0; border: 0;
  border-radius: 5px; background: var(--ui-accent-fill); color: var(--ui-on-accent); cursor: pointer; opacity: 0; pointer-events: none;
}
.code-line:hover .line-comment-trigger:not(:disabled), .line-comment-trigger:focus-visible { opacity: 1; pointer-events: auto; }
.code-truncated { margin: 0; padding: 10px 16px; border-top: 1px solid var(--ui-hairline); color: var(--ui-muted); font-family: var(--ui-font); font-size: var(--ui-font-sm); text-align: center; }
.tok-comment { color: var(--ui-muted); font-style: italic; }
.tok-string { color: var(--ui-success); }
.tok-number { color: var(--ui-warning); }
.tok-keyword { color: var(--ui-accent); }
.line-comment {
  position: sticky; left: 12px; grid-column: 1 / -1; width: min(480px, calc(100vw - 24px));
  margin: 6px 0 10px 12px; padding: 12px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius-panel);
  background: var(--ui-surface); box-shadow: var(--ui-shadow); font-family: var(--ui-font); font-size: var(--ui-font-size); line-height: 1.45;
}
@supports (width: 1cqw) { .line-comment { width: min(480px, calc(100cqw - 24px)); } }
.line-comment-heading { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; color: var(--ui-muted); }
.line-comment-heading strong { color: var(--ui-text); font-weight: 600; }
.line-comment-heading small { margin-left: auto; padding: 1px 8px; border-radius: 999px; background: var(--ui-subtle); font-size: var(--ui-font-sm); }
.line-comment textarea { display: block; width: 100%; min-height: 72px; resize: vertical; padding: 8px 10px; border: 1px solid transparent; border-radius: var(--ui-radius); background: var(--ui-subtle); line-height: 1.5; }
.line-comment textarea:focus { border-color: var(--ui-accent); background: var(--ui-surface); outline: 0; }
.line-comment-footer { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.line-comment-footer .ui-button:first-of-type { margin-left: auto; }
.line-comment-footer kbd { color: var(--ui-muted); font-family: var(--ui-font); font-size: var(--ui-font-xs); }

/* 查找 */
.find-bar { display: flex; flex: 0 0 auto; align-items: center; gap: 4px; padding: 4px 8px; border-bottom: 1px solid var(--ui-hairline); color: var(--ui-muted); }
.find-bar input { flex: 1; min-width: 0; height: 28px; padding: 0 8px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius); background: var(--ui-surface); }
.find-bar small { min-width: 44px; font-size: var(--ui-font-sm); font-variant-numeric: tabular-nums; text-align: right; }
.find-action.ui-button { width: 26px; height: 26px; }
.find-match { background: var(--ui-selection); color: inherit; border-radius: 2px; }
.find-match.is-current { background: var(--ui-warning); color: var(--ui-surface); }

/* Markdown */
.markdown { max-width: 860px; padding: 16px 24px 48px; line-height: 1.65; overflow-wrap: anywhere; }
.markdown h1, .markdown h2, .markdown h3, .markdown h4, .markdown h5, .markdown h6 { margin: 20px 0 8px; line-height: 1.3; }
.markdown h1 { font-size: 1.6em; } .markdown h2 { font-size: 1.35em; } .markdown h3 { font-size: 1.15em; }
.markdown h1, .markdown h2 { padding-bottom: 6px; border-bottom: 1px solid var(--ui-hairline); }
.markdown > :first-child { margin-top: 0; }
.markdown p, .markdown ul, .markdown ol, .markdown blockquote, .markdown .md-pre, .markdown .md-table { margin: 0 0 10px; }
.markdown ul, .markdown ol { padding-left: 22px; }
.markdown li.md-task { list-style: none; margin-left: -20px; }
.markdown li.md-task input { margin: 0 6px 0 0; vertical-align: middle; }
.markdown blockquote { padding: 2px 12px; border-left: 3px solid var(--ui-border); color: var(--ui-muted); }
.markdown hr { border: 0; border-top: 1px solid var(--ui-hairline); margin: 16px 0; }
.md-code { padding: 1px 5px; border-radius: 5px; background: var(--ui-subtle); font-family: var(--ui-mono); font-size: .9em; }
.md-pre { overflow: auto; padding: 10px 12px; border-radius: var(--ui-radius); background: var(--ui-subtle); font-family: var(--ui-mono); font-size: var(--ui-font-code); line-height: var(--ui-line-code); }
.md-pre code { font: inherit; }
.md-table { overflow-x: auto; }
.md-table table { border-collapse: collapse; }
.md-table th, .md-table td { padding: 5px 10px; border: 1px solid var(--ui-border); text-align: left; vertical-align: top; overflow-wrap: normal; }
.md-table th { background: var(--ui-subtle); font-weight: 600; }
.md-link { display: inline; padding: 0; border: 0; background: transparent; color: var(--ui-accent); cursor: pointer; text-align: left; text-decoration: underline; }
.md-image { max-width: 100%; }
.md-missing { color: var(--ui-muted); font-style: italic; }

.image-view { display: flex; min-height: 100%; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 16px; }
.image-view img { max-width: 100%; max-height: calc(100vh - 160px); border: 1px solid var(--ui-hairline); background: var(--ui-subtle); object-fit: contain; }
.image-view small { color: var(--ui-muted); font-size: var(--ui-font-sm); }

/* 浮层 */
.menu-backdrop { position: fixed; inset: 0; z-index: 10; }
.menu { position: fixed; min-width: 210px; max-width: calc(100vw - 16px); max-height: calc(100vh - 16px); overflow: auto; padding: 5px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius-panel); background: var(--ui-surface); box-shadow: var(--ui-shadow); visibility: hidden; }
.menu.is-placed { visibility: visible; }
.menu hr { margin: 4px 6px; border: 0; border-top: 1px solid var(--ui-hairline); }
.menu-item { display: flex; width: 100%; height: 28px; align-items: center; gap: 8px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; cursor: pointer; text-align: left; }
.menu-item:hover:not(:disabled), .menu-item:focus-visible { background: var(--ui-hover); outline: 0; }
.menu-item:disabled { cursor: default; opacity: .45; }
.menu-item.is-danger { color: var(--ui-danger); }
.menu-icon { display: grid; flex: 0 0 14px; place-items: center; color: var(--ui-muted); }
.menu-item.is-danger .menu-icon { color: inherit; }
.menu-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.menu-item kbd { color: var(--ui-muted); font-family: var(--ui-font); font-size: var(--ui-font-xs); }
.dialog-backdrop { position: fixed; inset: 0; z-index: 11; display: grid; place-items: center; padding: 16px; background: rgba(0, 0, 0, .35); }
.dialog { width: min(360px, 100%); padding: 16px; border: 1px solid var(--ui-hairline); border-radius: var(--ui-radius-panel); background: var(--ui-surface); box-shadow: var(--ui-shadow); }
.dialog strong { overflow-wrap: anywhere; font-weight: 600; }
.dialog p { margin: 6px 0 14px; color: var(--ui-muted); }
.dialog footer { display: flex; justify-content: flex-end; gap: 8px; }
`;

// frontend-src/tree-view.js
function editRow(controller, depth, isDirectory) {
  const edit = controller.state.edit;
  const row = element("div", "tree-row is-editing");
  row.style.setProperty("--depth", String(depth));
  const glyph = element("span", "tree-icon");
  glyph.append(isDirectory ? icon("folder") : fileIcon(edit.value));
  const input = element("input", "tree-input");
  input.value = edit.value;
  input.setAttribute("aria-label", edit.mode === "rename" ? "新名称" : isDirectory ? "新文件夹名称" : "新文件名称");
  input.spellcheck = false;
  input.addEventListener("input", () => {
    edit.value = input.value;
  });
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      void controller.commitEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      controller.cancelEdit();
    }
  });
  input.addEventListener("blur", () => {
    queueMicrotask(() => {
      if (input.isConnected) void controller.commitEdit();
    });
  });
  queueMicrotask(() => {
    if (!input.isConnected) return;
    input.focus();
    if (edit.select) {
      const dot = input.value.lastIndexOf(".");
      input.setSelectionRange(0, dot > 0 && !isDirectory ? dot : input.value.length);
      edit.select = false;
    }
  });
  row.append(element("span", "tree-chevron"), glyph, input);
  return row;
}
function entryRow(controller, entry, depth, { secondary = "" } = {}) {
  const { state } = controller;
  if (state.edit?.mode === "rename" && state.edit.path === entry.path && !state.query) {
    return editRow(controller, depth, entry.isDirectory);
  }
  const expanded = entry.isDirectory && state.expanded.has(entry.path) && !state.query;
  const row = actionButton("tree-row", entry.isDirectory ? `展开 ${entry.name}` : `打开 ${entry.name}`, () => {
    state.focused = entry.path;
    if (!entry.isDirectory) void controller.openFile(entry.path);
    else if (state.query) void controller.reveal(entry.path, { expand: true });
    else void controller.toggleDirectory(entry.path);
  });
  row.dataset.path = entry.path;
  row.dataset.directory = String(entry.isDirectory);
  row.setAttribute("role", "treeitem");
  row.setAttribute("aria-level", String(depth + 1));
  if (entry.isDirectory) row.setAttribute("aria-expanded", String(expanded));
  if (state.active === entry.path) row.classList.add("is-active");
  row.setAttribute("aria-selected", String(state.active === entry.path));
  row.style.setProperty("--depth", String(depth));
  row.title = entry.isDirectory ? entry.path : `${entry.path}
${formatFileSize(entry.size)}`;
  const chevron = element("span", `tree-chevron${expanded ? " is-open" : ""}`);
  if (entry.isDirectory) chevron.append(icon("chevronRight", 12));
  const glyph = element("span", `tree-icon${entry.isDirectory ? " is-directory" : ""}`);
  glyph.append(entry.isDirectory ? icon(expanded ? "folderOpen" : "folder") : fileIcon(entry.name));
  row.append(chevron, glyph, element("span", "tree-name", entry.name));
  if (secondary) row.append(element("small", "tree-secondary", secondary));
  row.addEventListener("dblclick", () => {
    if (!entry.isDirectory) void controller.openFile(entry.path, { pin: true });
  });
  onContextMenu(row, controller, () => {
    state.focused = entry.path;
    return entryMenu(controller, entry);
  });
  return row;
}
function appendDirectory(list2, controller, directory, depth) {
  const { state } = controller;
  if (state.edit?.mode === "create" && state.edit.directory === directory) list2.append(editRow(controller, depth, state.edit.isDirectory));
  const error = state.directoryErrors.get(directory);
  if (error) {
    const notice = errorNotice(error, () => void controller.loadDirectory(directory));
    notice.style.setProperty("--depth", String(depth));
    list2.append(notice);
    return;
  }
  const entries = state.directories.get(directory);
  if (!entries) {
    const loading = loadingPanel(directory ? 2 : 8);
    loading.style.setProperty("--depth", String(depth));
    list2.append(loading);
    return;
  }
  for (const entry of entries) {
    list2.append(entryRow(controller, entry, depth));
    if (entry.isDirectory && state.expanded.has(entry.path)) appendDirectory(list2, controller, entry.path, depth + 1);
  }
  if (!directory && !entries.length && !state.edit) list2.append(emptyPanel("项目目录为空"));
}
function appendResults(list2, controller) {
  const { state } = controller;
  if (state.searchError) list2.append(errorNotice(state.searchError, () => void controller.search()));
  else if (!state.results) list2.append(loadingPanel(4));
  else if (!state.results.length) list2.append(emptyPanel(state.searching ? "正在查找…" : "没有匹配的文件", { iconName: "search" }));
  else {
    for (const entry of state.results) list2.append(entryRow(controller, entry, 0, { secondary: parentPath(entry.path) }));
    if (state.results.length >= MAX_SEARCH_RESULTS) list2.append(element("p", "tree-more", `只显示前 ${MAX_SEARCH_RESULTS} 条，请输入更具体的名字`));
  }
}
function moveFocus(list2, row, step) {
  const rows = [...list2.querySelectorAll("button.tree-row")];
  rows[Math.min(Math.max(rows.indexOf(row) + step, 0), rows.length - 1)]?.focus();
}
function handleKey(controller, list2, event) {
  const row = event.target.closest?.("button.tree-row");
  if (!row) return;
  const { path } = row.dataset;
  const isDirectory = row.dataset.directory === "true";
  const expanded = row.getAttribute("aria-expanded") === "true";
  const command = event.metaKey || event.ctrlKey;
  const actions = {
    ArrowDown: () => moveFocus(list2, row, 1),
    ArrowUp: () => moveFocus(list2, row, -1),
    ArrowRight: () => {
      if (isDirectory && !expanded) void controller.toggleDirectory(path);
      else moveFocus(list2, row, 1);
    },
    ArrowLeft: () => {
      if (isDirectory && expanded) void controller.toggleDirectory(path);
      else [...list2.querySelectorAll("button.tree-row")].find((item) => item.dataset.path === parentPath(path))?.focus();
    },
    F2: () => void controller.startRename(path),
    Delete: () => controller.askTrash(path, isDirectory),
    Backspace: () => {
      if (event.metaKey) controller.askTrash(path, isDirectory);
    }
  };
  if (command && event.key.toLowerCase() === "c") {
    event.preventDefault();
    void controller.copyPath(path);
  } else if (actions[event.key]) {
    event.preventDefault();
    actions[event.key]();
  }
}
function createTree(controller) {
  const aside = element("aside", "tree-pane");
  aside.setAttribute("aria-label", "文件树");
  const head = element("div", "tree-head");
  const title = actionButton("tree-title", "项目根目录", () => controller.collapseAll());
  const titleName = element("strong", "");
  title.append(icon("folderOpen"), titleName);
  onContextMenu(title, controller, () => rootMenu(controller));
  head.append(
    title,
    iconButton("tree-action", "新建文件", "filePlus", () => void controller.startCreate(targetDirectory(controller), false)),
    iconButton("tree-action", "新建文件夹", "folderPlus", () => void controller.startCreate(targetDirectory(controller), true)),
    iconButton("tree-action", "刷新", "refresh", () => void controller.refresh())
  );
  const filter = element("label", "tree-filter");
  const input = element("input", "");
  input.type = "search";
  input.placeholder = "筛选文件…";
  input.setAttribute("aria-label", "筛选文件");
  input.spellcheck = false;
  input.addEventListener("input", () => controller.setQuery(input.value));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && input.value) {
      event.preventDefault();
      controller.setQuery("");
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      list2.querySelector("button.tree-row")?.focus();
    } else if (event.key === "Enter" && !event.isComposing) {
      list2.querySelector("button.tree-row")?.click();
    }
  });
  filter.append(icon("search", 14), input);
  const list2 = element("div", "tree-list");
  list2.setAttribute("role", "tree");
  list2.setAttribute("aria-label", "项目文件");
  list2.addEventListener("keydown", (event) => handleKey(controller, list2, event));
  onContextMenu(list2, controller, () => rootMenu(controller));
  aside.append(head, filter, list2);
  return {
    node: aside,
    render() {
      titleName.textContent = controller.rootName();
      title.title = controller.state.folderPath;
      const focused = list2.contains(document.activeElement) ? document.activeElement.dataset.path : null;
      const top = list2.scrollTop;
      const content = document.createDocumentFragment();
      if (controller.state.query.trim()) appendResults(content, controller);
      else appendDirectory(content, controller, "", 0);
      list2.replaceChildren(content);
      list2.scrollTop = top;
      if (focused !== null) this.row(focused)?.focus({ preventScroll: true });
    },
    row(path) {
      return [...list2.querySelectorAll("button.tree-row")].find((item) => item.dataset.path === path) ?? null;
    },
    setFilter(value) {
      if (input.value !== value) input.value = value;
    }
  };
}
function targetDirectory(controller) {
  const { focused, directories } = controller.state;
  if (!focused) return "";
  const parent = parentPath(focused);
  const entry = directories.get(parent)?.find((item) => joinPath(parent, item.name) === focused);
  return entry?.isDirectory && controller.state.expanded.has(focused) ? focused : parent;
}

// frontend-src/view.js
var NARROW_WIDTH = 600;
var MIN_TREE_WIDTH = 180;
var MIN_PREVIEW_WIDTH = 280;
var REGIONS = ["tabs", "bar", "preview", "tree", "layout", "overlay"];
function createView(root, controller) {
  const app = element("section", "pf");
  const tabs = element("div", "tabs");
  tabs.setAttribute("role", "tablist");
  const bar = element("header", "bar");
  const body = element("div", "body");
  const preview = createPreview(controller);
  const tree = createTree(controller);
  const splitter = element("div", "splitter");
  splitter.setAttribute("role", "separator");
  splitter.setAttribute("aria-orientation", "vertical");
  splitter.setAttribute("aria-label", "调整文件树宽度");
  splitter.tabIndex = 0;
  const overlay = createOverlay(controller);
  body.append(preview.node, splitter, tree.node);
  app.append(tabs, bar, body, overlay.node);
  root.replaceChildren(element("style", "", styles), app);
  let narrow = false;
  let narrowPane = "tree";
  function layout() {
    const { state } = controller;
    app.classList.toggle("is-narrow", narrow);
    const treeVisible = narrow ? narrowPane === "tree" || !state.active : !state.treeHidden;
    const previewVisible = !narrow || !treeVisible;
    tree.node.hidden = !treeVisible;
    preview.node.hidden = !previewVisible;
    splitter.hidden = narrow || !treeVisible;
    const total = app.clientWidth || NARROW_WIDTH;
    const width = Math.min(Math.max(state.treeWidth, MIN_TREE_WIDTH), Math.max(MIN_TREE_WIDTH, total - MIN_PREVIEW_WIDTH));
    app.style.setProperty("--tree-width", `${width}px`);
    bar.querySelector(".tree-toggle")?.setAttribute("aria-pressed", String(treeVisible));
  }
  function resize(width) {
    controller.state.treeWidth = Math.round(width);
    layout();
    controller.persist();
  }
  splitter.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    splitter.setPointerCapture(event.pointerId);
    const right = body.getBoundingClientRect().right;
    const move = (moved) => resize(right - moved.clientX);
    const stop = () => {
      splitter.removeEventListener("pointermove", move);
      splitter.removeEventListener("pointerup", stop);
    };
    splitter.addEventListener("pointermove", move);
    splitter.addEventListener("pointerup", stop);
  });
  splitter.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: 24, ArrowRight: -24 }[event.key];
    if (!step) return;
    event.preventDefault();
    resize(tree.node.getBoundingClientRect().width + step);
  });
  app.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f" && controller.state.active && !preview.node.hidden) {
      event.preventDefault();
      controller.openFind();
    }
  });
  app.addEventListener("contextmenu", (event) => {
    if (!event.target.closest("input, textarea")) event.preventDefault();
  });
  const closeMenu = () => controller.closeMenu();
  window.addEventListener("blur", closeMenu);
  window.addEventListener("resize", closeMenu);
  const observer = new ResizeObserver(([entry]) => {
    const next = entry.contentRect.width < NARROW_WIDTH;
    if (next !== narrow && next) narrowPane = controller.state.active ? "preview" : "tree";
    narrow = next;
    layout();
  });
  observer.observe(app);
  return {
    render(regions) {
      const all = regions.includes("all");
      const wants = (name) => all || regions.includes(name);
      if (!controller.project) {
        app.replaceChildren(emptyPanel("尚未绑定项目"), overlay.node);
        return;
      }
      if (tabs.parentElement !== app) app.replaceChildren(tabs, bar, body, overlay.node);
      for (const name of REGIONS) {
        if (!wants(name)) continue;
        if (name === "tabs") renderTabs(controller, tabs);
        else if (name === "bar") {
          renderBar(controller, bar);
          layout();
        } else if (name === "preview") preview.render();
        else if (name === "tree") tree.render();
        else if (name === "layout") layout();
        else overlay.render();
      }
    },
    rememberScroll: (path) => preview.rememberScroll(path),
    focusFind: () => preview.focusFind(),
    setFilter: (value) => tree.setFilter(value),
    showTree() {
      narrowPane = "tree";
      layout();
    },
    showPreview() {
      narrowPane = "preview";
      layout();
    },
    toggleTree() {
      if (narrow) narrowPane = narrowPane === "tree" ? "preview" : "tree";
      else controller.state.treeHidden = !controller.state.treeHidden;
      layout();
    },
    scrollTreeTo(path) {
      const row = tree.row(path);
      row?.scrollIntoView({ block: "nearest" });
      row?.focus({ preventScroll: true });
    },
    dispose() {
      observer.disconnect();
      window.removeEventListener("blur", closeMenu);
      window.removeEventListener("resize", closeMenu);
    }
  };
}

// frontend-src/controller.js
var SEARCH_DELAY_MS = 200;
var TOAST_MS = 2600;
var MAX_RESTORED_TABS = 12;
function initialState() {
  return {
    // 目录树
    directories: /* @__PURE__ */ new Map(),
    loading: /* @__PURE__ */ new Set(),
    directoryErrors: /* @__PURE__ */ new Map(),
    expanded: /* @__PURE__ */ new Set(),
    focused: "",
    folderPath: "",
    projectName: "",
    // 筛选
    query: "",
    results: null,
    searching: false,
    searchError: "",
    // 页签：{ path, name, pinned }，内容按路径缓存
    tabs: [],
    active: "",
    documents: /* @__PURE__ */ new Map(),
    // 行内编辑：改名 { mode: "rename", path } 或新建 { mode: "create", directory, isDirectory }，value 是输入框的内容
    edit: null,
    comment: "",
    commentLine: null,
    submittingComment: false,
    find: null,
    // 外观
    treeHidden: false,
    treeWidth: 260,
    wrap: true,
    sources: /* @__PURE__ */ new Set(),
    platform: "",
    editors: [],
    opener: "",
    menu: null,
    confirm: null,
    toast: null
  };
}
var ProjectFilesController = class {
  constructor(api, storage) {
    this.api = api;
    this.storage = storage;
    this.state = initialState();
    this.project = null;
    this.composerWritable = false;
    this.revision = 0;
    this.requests = /* @__PURE__ */ new Map();
    this.view = null;
    this.searchTimer = 0;
    this.toastTimer = 0;
  }
  async mount(root, context) {
    this.view = createView(root, this);
    console.info("project-files.mount", { composerWritable: composerWritable(context), projectBound: Boolean(projectId(context)) });
    this.applyContext(context);
    this.onVisible = () => {
      if (document.visibilityState === "visible") void this.refresh({ quiet: true });
    };
    document.addEventListener("visibilitychange", this.onVisible);
  }
  update(context) {
    this.applyContext(context);
  }
  dispose() {
    console.debug("project-files.dispose");
    this.revision += 1;
    clearTimeout(this.searchTimer);
    clearTimeout(this.toastTimer);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.view?.dispose();
    this.view = null;
  }
  render(...regions) {
    this.view?.render(regions);
  }
  applyContext(context) {
    this.composerWritable = composerWritable(context);
    const project = projectId(context);
    if (project === this.project) {
      this.render("bar", "preview");
      return;
    }
    this.project = project;
    this.revision += 1;
    this.requests.clear();
    this.state = initialState();
    if (project) this.restore();
    this.render("all");
    if (!project) return;
    void this.loadDirectory("");
    for (const directory of this.state.expanded) void this.loadDirectory(directory);
    if (this.state.active) void this.loadDocument(this.state.active);
    void this.loadOpeners();
    void this.loadProjectName();
  }
  restore() {
    const saved = this.storage.load();
    if (!saved || saved.project !== this.project) return;
    const state = this.state;
    for (const path of saved.expanded ?? []) state.expanded.add(path);
    state.tabs = (saved.tabs ?? []).slice(0, MAX_RESTORED_TABS).map((path) => ({ path, name: baseName(path), pinned: true }));
    state.active = state.tabs.some((tab) => tab.path === saved.active) ? saved.active : state.tabs[0]?.path ?? "";
    state.treeHidden = saved.treeHidden === true;
    state.wrap = saved.wrap !== false;
    if (Number.isFinite(saved.treeWidth)) state.treeWidth = saved.treeWidth;
    if (typeof saved.opener === "string") state.opener = saved.opener;
  }
  persist() {
    if (!this.project) return;
    const { state } = this;
    this.storage.save({
      project: this.project,
      expanded: [...state.expanded].slice(0, 200),
      tabs: state.tabs.map((tab) => tab.path),
      active: state.active,
      treeHidden: state.treeHidden,
      treeWidth: state.treeWidth,
      wrap: state.wrap,
      opener: state.opener
    });
  }
  // latest 开始一个按 key 区分的请求，返回“结果是否还有用”。
  latest(key) {
    const revision = this.revision;
    const request = (this.requests.get(key) ?? 0) + 1;
    this.requests.set(key, request);
    return () => this.revision === revision && this.requests.get(key) === request;
  }
  toast(message, isError = false) {
    clearTimeout(this.toastTimer);
    this.state.toast = { message, isError };
    this.render("overlay");
    this.toastTimer = setTimeout(() => {
      this.state.toast = null;
      this.render("overlay");
    }, isError ? TOAST_MS * 2 : TOAST_MS);
  }
  // run 执行一个用户动作，失败时提示。
  async run(what, action) {
    const revision = this.revision;
    try {
      await action();
    } catch (error) {
      console.error("project-files.action.failed", { action: what, errorType: error instanceof Error ? error.name : typeof error });
      if (this.revision === revision) this.toast(`${what}失败：${errorText(error)}`, true);
    }
  }
  async loadOpeners() {
    const current = this.latest("openers");
    await this.run("读取打开方式", async () => {
      const { platform, editors } = openerList(await this.api.openers());
      if (!current()) return;
      this.state.platform = platform;
      this.state.editors = editors;
      this.render("bar");
    });
  }
  async loadProjectName() {
    const current = this.latest("project");
    try {
      const projects = await this.api.projects();
      if (!current()) return;
      const found = (Array.isArray(projects) ? projects : []).find((item) => item?.id === this.project);
      this.state.projectName = typeof found?.name === "string" ? found.name : "";
      this.render("bar", "tree");
    } catch (error) {
      console.warn("project-files.project-name.failed", { errorType: error instanceof Error ? error.name : typeof error });
    }
  }
  rootName() {
    const { projectName, folderPath } = this.state;
    return projectName || folderPath.split(/[/\\]/).filter(Boolean).at(-1) || "项目文件";
  }
  words() {
    return platformWords(this.state.platform);
  }
  // 目录树
  async loadDirectory(directory, { quiet = false } = {}) {
    const current = this.latest(`directory:${directory}`);
    const { state } = this;
    if (!quiet) {
      state.loading.add(directory);
      state.directoryErrors.delete(directory);
      this.render("tree");
    }
    try {
      const result = listing(await this.api.list(directory));
      if (!current()) return;
      state.directories.set(directory, result.entries);
      state.directoryErrors.delete(directory);
      if (result.folderPath) state.folderPath = result.folderPath;
    } catch (error) {
      if (!current()) return;
      console.error("project-files.directory-list.failed", { errorType: error instanceof Error ? error.name : typeof error });
      if (directory && quiet) {
        state.expanded.delete(directory);
        state.directories.delete(directory);
      } else {
        state.directoryErrors.set(directory, `列出项目文件失败：${errorText(error)}`);
      }
    }
    state.loading.delete(directory);
    this.render("tree", "bar");
  }
  async refresh({ quiet = false } = {}) {
    if (!this.project || this.state.edit) return;
    const directories = ["", ...this.state.expanded];
    await Promise.all(directories.map((directory) => this.loadDirectory(directory, { quiet })));
    if (this.state.active && !this.state.commentLine) await this.loadDocument(this.state.active, { quiet });
    if (this.state.query) await this.search();
  }
  async toggleDirectory(path) {
    const { state } = this;
    state.focused = path;
    if (state.expanded.has(path)) {
      state.expanded.delete(path);
      this.persist();
      this.render("tree");
      return;
    }
    state.expanded.add(path);
    this.persist();
    this.render("tree");
    if (!state.directories.has(path)) await this.loadDirectory(path);
  }
  collapseAll() {
    this.state.expanded.clear();
    this.persist();
    this.render("tree");
  }
  // reveal 在文件树里展开到 path 并把焦点放上去。
  async reveal(path, { expand = false } = {}) {
    const { state } = this;
    state.treeHidden = false;
    this.setQueryState("");
    const directories = [...ancestors(path), ...expand && path ? [path] : []];
    for (const directory of directories) state.expanded.add(directory);
    state.focused = path;
    this.persist();
    this.view?.showTree();
    this.render("tree", "layout", "bar");
    await Promise.all(directories.filter((directory) => !state.directories.has(directory)).map((directory) => this.loadDirectory(directory)));
    this.view?.scrollTreeTo(path);
  }
  setQueryState(query) {
    this.state.query = query;
    if (!query) {
      clearTimeout(this.searchTimer);
      this.state.results = null;
      this.state.searching = false;
      this.state.searchError = "";
    }
    this.view?.setFilter(query);
  }
  setQuery(query) {
    this.setQueryState(query);
    clearTimeout(this.searchTimer);
    if (query.trim()) {
      this.state.searching = true;
      this.searchTimer = setTimeout(() => void this.search(), SEARCH_DELAY_MS);
    }
    this.render("tree");
  }
  async search() {
    const current = this.latest("search");
    const query = this.state.query.trim();
    if (!query) return;
    try {
      const results = searchEntries(await this.api.search(query));
      if (!current() || this.state.query.trim() !== query) return;
      this.state.results = results;
      this.state.searchError = "";
    } catch (error) {
      if (!current() || this.state.query.trim() !== query) return;
      this.state.searchError = `搜索失败：${errorText(error)}`;
    }
    this.state.searching = false;
    this.render("tree");
  }
  // 页签与预览
  async openFile(path, { pin = false } = {}) {
    const { state } = this;
    let tab = state.tabs.find((item) => item.path === path);
    if (!tab) {
      tab = { path, name: baseName(path), pinned: pin };
      const preview = state.tabs.findIndex((item) => !item.pinned);
      if (preview >= 0 && !pin) {
        state.documents.delete(state.tabs[preview].path);
        state.tabs[preview] = tab;
      } else {
        const after = state.tabs.findIndex((item) => item.path === state.active);
        state.tabs.splice(after < 0 ? state.tabs.length : after + 1, 0, tab);
      }
    }
    if (pin) tab.pinned = true;
    state.focused = path;
    this.view?.showPreview();
    this.activate(path);
    if (!state.documents.has(path)) await this.loadDocument(path);
  }
  activate(path) {
    const { state } = this;
    if (state.active !== path) {
      this.view?.rememberScroll(state.active);
      state.comment = "";
      state.commentLine = null;
      state.submittingComment = false;
      state.find = null;
    }
    state.active = path;
    this.persist();
    this.render("tabs", "bar", "preview", "tree", "layout");
    if (path && !state.documents.has(path)) void this.loadDocument(path);
  }
  closeTabs(paths) {
    const { state } = this;
    const closing = new Set(paths);
    const index = state.tabs.findIndex((tab) => tab.path === state.active);
    state.tabs = state.tabs.filter((tab) => !closing.has(tab.path));
    for (const path of closing) state.documents.delete(path);
    if (closing.has(state.active)) {
      const next = state.tabs[Math.min(Math.max(index, 0), state.tabs.length - 1)];
      state.active = "";
      this.activate(next?.path ?? "");
      return;
    }
    this.persist();
    this.render("tabs");
  }
  async loadDocument(path, { quiet = false } = {}) {
    const current = this.latest(`document:${path}`);
    const { state } = this;
    const kind = previewKind(baseName(path));
    if (!quiet || !state.documents.has(path)) {
      state.documents.set(path, { kind, loading: true });
      this.render("preview");
    }
    let document_;
    try {
      if (kind === "image") {
        const image = await this.api.readImage(path);
        if (typeof image?.data !== "string" || typeof image.mimeType !== "string") throw new Error("图片读取结果无效");
        document_ = { kind, source: `data:${image.mimeType};base64,${image.data}` };
      } else {
        document_ = { kind, content: fileContent(await this.api.read(path)) };
      }
    } catch (error) {
      console.warn("project-files.file-read.failed", { errorType: error instanceof Error ? error.name : typeof error });
      document_ = { kind, error: errorText(error) };
    }
    if (!current() || !state.tabs.some((tab) => tab.path === path)) return;
    const before = state.documents.get(path);
    state.documents.set(path, document_);
    const unchanged = quiet && before && before.content === document_.content && before.source === document_.source && before.error === document_.error;
    if (!unchanged && state.active === path) this.render("preview");
  }
  toggleSource(path) {
    const { sources } = this.state;
    if (sources.has(path)) sources.delete(path);
    else sources.add(path);
    this.render("bar", "preview");
  }
  toggleWrap() {
    this.state.wrap = !this.state.wrap;
    this.persist();
    this.render("preview");
  }
  toggleTree() {
    this.view?.toggleTree();
    this.persist();
  }
  openFind() {
    if (!this.state.active) return;
    this.state.find = { query: this.state.find?.query ?? "", index: 0 };
    this.render("preview");
    this.view?.focusFind();
  }
  closeFind() {
    this.state.find = null;
    this.render("preview");
  }
  // 打开、复制、会话
  // openers 是 path 可用的打开方式。
  openersFor(path, isDirectory) {
    const words = this.words();
    const out = [];
    if (!isDirectory && opensWithDefaultApp(baseName(path))) out.push({ id: "default", name: "默认程序", label: "用默认程序打开", icon: "external" });
    for (const editor of this.state.editors) {
      if (!isDirectory || editor.folders) out.push({ id: editor.id, name: editor.name, label: `用 ${editor.name} 打开`, icon: "code" });
    }
    out.push({ id: "reveal", name: words.reveal, label: words.reveal, icon: "folder" });
    return out;
  }
  // 路径栏“打开”按钮用上次选过的方式，没有时用第一个。
  preferredOpener(path) {
    const openers = this.openersFor(path, false);
    return openers.find((item) => item.id === this.state.opener) ?? openers[0];
  }
  async openWith(path, opener, { remember = false } = {}) {
    if (remember) {
      this.state.opener = opener;
      this.persist();
      this.render("bar");
    }
    await this.run("打开", () => this.api.open(path, opener));
  }
  async copy(text2, what) {
    await this.run("复制", async () => {
      await this.api.copy(text2);
      this.toast(`已复制${what}`);
    });
  }
  copyPath(path) {
    return this.copy(absolutePath(this.state.folderPath, path), "路径");
  }
  copyRelativePath(path) {
    return this.copy(path || ".", "相对路径");
  }
  async addPath(path, isDirectory) {
    if (!this.composerWritable) return;
    await this.run("添加到会话", async () => {
      await this.api.addPath({ path, expectedIsDirectory: isDirectory });
      this.toast(`已将“${baseName(path)}”添加到会话`);
    });
  }
  startComment(line) {
    if (!this.composerWritable) return;
    this.state.comment = "";
    this.state.commentLine = line;
    this.render("preview");
  }
  cancelComment() {
    this.state.comment = "";
    this.state.commentLine = null;
    this.render("preview");
  }
  async submitComment(line, code) {
    const { state } = this;
    const path = state.active;
    if (!this.composerWritable || !path || state.submittingComment) return;
    await this.run(`添加第 ${line} 行评论`, async () => {
      const comment = commentText(state.comment);
      state.submittingComment = true;
      this.render("preview");
      try {
        await this.api.addLineComment({ comment, expectedLine: code, line, path });
        if (state.active === path) this.cancelComment();
        this.toast("已添加到对话框");
      } finally {
        state.submittingComment = false;
        this.render("preview");
      }
    });
  }
  // 新建、改名、删除
  async startCreate(directory, isDirectory) {
    const { state } = this;
    state.treeHidden = false;
    this.setQueryState("");
    if (directory) {
      for (const parent of [...ancestors(directory), directory]) state.expanded.add(parent);
    }
    state.edit = { mode: "create", directory, isDirectory, value: "" };
    this.view?.showTree();
    this.render("tree", "layout", "bar");
    if (directory && !state.directories.has(directory)) await this.loadDirectory(directory);
  }
  async startRename(path) {
    await this.reveal(path);
    this.state.edit = { mode: "rename", path, value: baseName(path), select: true };
    this.render("tree");
  }
  cancelEdit() {
    if (!this.state.edit) return;
    this.state.edit = null;
    this.render("tree");
  }
  async commitEdit() {
    const { state } = this;
    const edit = state.edit;
    if (!edit || edit.busy) return;
    const unchanged = !edit.value.trim() || edit.mode === "rename" && edit.value === baseName(edit.path);
    if (unchanged) {
      this.cancelEdit();
      return;
    }
    let name;
    try {
      name = checkName(edit.value);
    } catch (error) {
      this.toast(errorText(error), true);
      return;
    }
    edit.busy = true;
    await this.run(edit.mode === "rename" ? "重命名" : "新建", async () => {
      try {
        if (edit.mode === "rename") await this.rename(edit.path, name);
        else await this.create(edit.directory, name, edit.isDirectory);
      } finally {
        edit.busy = false;
      }
    });
  }
  async rename(path, name) {
    const { state } = this;
    const result = await this.api.rename(path, name);
    const to = result?.path || joinPath(parentPath(path), name);
    state.edit = null;
    state.tabs = state.tabs.map((tab) => {
      const moved = movedPath(tab.path, path, to);
      return moved === tab.path ? tab : { ...tab, path: moved, name: baseName(moved) };
    });
    state.active = movedPath(state.active, path, to);
    state.focused = to;
    state.expanded = new Set([...state.expanded].map((item) => movedPath(item, path, to)));
    for (const map of [state.documents, state.directories]) {
      for (const key of [...map.keys()]) {
        if (!isInside(key, path)) continue;
        map.delete(key);
      }
    }
    this.persist();
    await this.loadDirectory(parentPath(to), { quiet: true });
    await Promise.all([...state.expanded].filter((item) => isInside(item, to)).map((item) => this.loadDirectory(item)));
    this.render("tabs", "bar", "preview", "tree");
    if (state.active) await this.loadDocument(state.active);
  }
  async create(directory, name, isDirectory) {
    const { state } = this;
    const path = joinPath(directory, name);
    await this.api.create(path, isDirectory);
    state.edit = null;
    await this.loadDirectory(directory, { quiet: true });
    state.focused = path;
    if (isDirectory) this.render("tree");
    else await this.openFile(path, { pin: true });
  }
  askTrash(path, isDirectory) {
    const words = this.words();
    this.state.confirm = {
      title: `把“${baseName(path)}”移到${words.trash}？`,
      detail: isDirectory ? `文件夹里的内容会一起移走，可以在${words.trash}里找回。` : `可以在${words.trash}里找回。`,
      action: `移到${words.trash}`,
      run: () => this.trash(path)
    };
    this.render("overlay");
  }
  async trash(path) {
    const { state } = this;
    await this.run(`移到${this.words().trash}`, async () => {
      await this.api.trash(path);
      state.expanded = new Set([...state.expanded].filter((item) => !isInside(item, path)));
      for (const key of [...state.directories.keys()]) if (isInside(key, path)) state.directories.delete(key);
      this.closeTabs(state.tabs.map((tab) => tab.path).filter((item) => isInside(item, path)));
      await this.loadDirectory(parentPath(path), { quiet: true });
      if (state.query) await this.search();
      this.toast(`已将“${baseName(path)}”移到${this.words().trash}`);
    });
  }
  closeConfirm(accepted) {
    const pending = this.state.confirm;
    this.state.confirm = null;
    this.render("overlay");
    if (accepted) void pending?.run();
  }
  showMenu(x, y, items) {
    this.state.menu = { x, y, items, opener: document.activeElement };
    this.render("overlay");
  }
  closeMenu({ restoreFocus = false } = {}) {
    const menu = this.state.menu;
    if (!menu) return;
    this.state.menu = null;
    this.render("overlay");
    if (restoreFocus && menu.opener?.isConnected) menu.opener.focus();
  }
};

// frontend-src/index.js
export function activate(host) {
  console.debug("project-files.activate", { apiVersion: host.apiVersion });
  const controller = new ProjectFilesController(createApi(host), {
    load: () => host.getState?.(),
    save: (value) => host.setState?.(value)
  });
  return {
    mount(root, context) {
      return controller.mount(root, context);
    },
    update(context) {
      return controller.update(context);
    },
    dispose() {
      return controller.dispose();
    }
  };
}
