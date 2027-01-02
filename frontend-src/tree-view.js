// 右侧文件树：项目名一行、筛选框、可展开的目录树或筛选结果。
import { fileIcon, icon } from "./icons.js";
import { entryMenu, rootMenu } from "./menus.js";
import { MAX_SEARCH_RESULTS, formatFileSize, joinPath, parentPath } from "./model.js";
import { actionButton, element, emptyPanel, errorNotice, iconButton, loadingPanel, onContextMenu } from "./view-utils.js";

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
  input.addEventListener("input", () => { edit.value = input.value; });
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
  // 重画时旧输入框失焦也会触发 blur，所以只认仍在页面上的那一个。
  input.addEventListener("blur", () => { queueMicrotask(() => { if (input.isConnected) void controller.commitEdit(); }); });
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
  row.title = entry.isDirectory ? entry.path : `${entry.path}\n${formatFileSize(entry.size)}`;
  const chevron = element("span", `tree-chevron${expanded ? " is-open" : ""}`);
  if (entry.isDirectory) chevron.append(icon("chevronRight", 12));
  const glyph = element("span", `tree-icon${entry.isDirectory ? " is-directory" : ""}`);
  glyph.append(entry.isDirectory ? icon(expanded ? "folderOpen" : "folder") : fileIcon(entry.name));
  row.append(chevron, glyph, element("span", "tree-name", entry.name));
  if (secondary) row.append(element("small", "tree-secondary", secondary));
  row.addEventListener("dblclick", () => { if (!entry.isDirectory) void controller.openFile(entry.path, { pin: true }); });
  onContextMenu(row, controller, () => {
    state.focused = entry.path;
    return entryMenu(controller, entry);
  });
  return row;
}

function appendDirectory(list, controller, directory, depth) {
  const { state } = controller;
  if (state.edit?.mode === "create" && state.edit.directory === directory) list.append(editRow(controller, depth, state.edit.isDirectory));
  const error = state.directoryErrors.get(directory);
  if (error) {
    const notice = errorNotice(error, () => void controller.loadDirectory(directory));
    notice.style.setProperty("--depth", String(depth));
    list.append(notice);
    return;
  }
  const entries = state.directories.get(directory);
  if (!entries) {
    const loading = loadingPanel(directory ? 2 : 8);
    loading.style.setProperty("--depth", String(depth));
    list.append(loading);
    return;
  }
  for (const entry of entries) {
    list.append(entryRow(controller, entry, depth));
    if (entry.isDirectory && state.expanded.has(entry.path)) appendDirectory(list, controller, entry.path, depth + 1);
  }
  if (!directory && !entries.length && !state.edit) list.append(emptyPanel("项目目录为空"));
}

function appendResults(list, controller) {
  const { state } = controller;
  if (state.searchError) list.append(errorNotice(state.searchError, () => void controller.search()));
  else if (!state.results) list.append(loadingPanel(4));
  else if (!state.results.length) list.append(emptyPanel(state.searching ? "正在查找…" : "没有匹配的文件", { iconName: "search" }));
  else {
    for (const entry of state.results) list.append(entryRow(controller, entry, 0, { secondary: parentPath(entry.path) }));
    if (state.results.length >= MAX_SEARCH_RESULTS) list.append(element("p", "tree-more", `只显示前 ${MAX_SEARCH_RESULTS} 条，请输入更具体的名字`));
  }
}

function moveFocus(list, row, step) {
  const rows = [...list.querySelectorAll("button.tree-row")];
  rows[Math.min(Math.max(rows.indexOf(row) + step, 0), rows.length - 1)]?.focus();
}

function handleKey(controller, list, event) {
  const row = event.target.closest?.("button.tree-row");
  if (!row) return;
  const { path } = row.dataset;
  const isDirectory = row.dataset.directory === "true";
  const expanded = row.getAttribute("aria-expanded") === "true";
  const command = event.metaKey || event.ctrlKey;
  const actions = {
    ArrowDown: () => moveFocus(list, row, 1),
    ArrowUp: () => moveFocus(list, row, -1),
    ArrowRight: () => { if (isDirectory && !expanded) void controller.toggleDirectory(path); else moveFocus(list, row, 1); },
    ArrowLeft: () => {
      if (isDirectory && expanded) void controller.toggleDirectory(path);
      else [...list.querySelectorAll("button.tree-row")].find((item) => item.dataset.path === parentPath(path))?.focus();
    },
    F2: () => void controller.startRename(path),
    Delete: () => controller.askTrash(path, isDirectory),
    Backspace: () => { if (event.metaKey) controller.askTrash(path, isDirectory); },
  };
  if (command && event.key.toLowerCase() === "c") {
    event.preventDefault();
    void controller.copyPath(path);
  } else if (actions[event.key]) {
    event.preventDefault();
    actions[event.key]();
  }
}

export function createTree(controller) {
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
    iconButton("tree-action", "刷新", "refresh", () => void controller.refresh()),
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
      list.querySelector("button.tree-row")?.focus();
    } else if (event.key === "Enter" && !event.isComposing) {
      list.querySelector("button.tree-row")?.click();
    }
  });
  filter.append(icon("search", 14), input);

  const list = element("div", "tree-list");
  list.setAttribute("role", "tree");
  list.setAttribute("aria-label", "项目文件");
  list.addEventListener("keydown", (event) => handleKey(controller, list, event));
  onContextMenu(list, controller, () => rootMenu(controller));
  aside.append(head, filter, list);

  return {
    node: aside,
    render() {
      titleName.textContent = controller.rootName();
      title.title = controller.state.folderPath;
      const focused = list.contains(document.activeElement) ? document.activeElement.dataset.path : null;
      const top = list.scrollTop;
      const content = document.createDocumentFragment();
      if (controller.state.query.trim()) appendResults(content, controller);
      else appendDirectory(content, controller, "", 0);
      list.replaceChildren(content);
      list.scrollTop = top;
      if (focused !== null) this.row(focused)?.focus({ preventScroll: true });
    },
    row(path) {
      return [...list.querySelectorAll("button.tree-row")].find((item) => item.dataset.path === path) ?? null;
    },
    setFilter(value) {
      if (input.value !== value) input.value = value;
    },
  };
}

// 新建按钮建在当前焦点所在的目录里。
function targetDirectory(controller) {
  const { focused, directories } = controller.state;
  if (!focused) return "";
  const parent = parentPath(focused);
  const entry = directories.get(parent)?.find((item) => joinPath(parent, item.name) === focused);
  return entry?.isDirectory && controller.state.expanded.has(focused) ? focused : parent;
}
