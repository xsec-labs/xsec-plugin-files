// 顶部：打开的文件页签，和路径栏（面包屑加当前文件的操作）。
import { fileIcon, icon } from "./icons.js";
import { entryMenu, openMenu, rootMenu, tabMenu } from "./menus.js";
import { ancestors, baseName, previewKind } from "./model.js";
import { actionButton, element, iconButton, onContextMenu } from "./view-utils.js";

export function renderTabs(controller, strip) {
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
    item.addEventListener("auxclick", (event) => { if (event.button === 1) controller.closeTabs([tab.path]); });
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
  onContextMenu(button, controller, () => (root ? rootMenu(controller) : entryMenu(controller, { path, isDirectory: !last })));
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

export function renderBar(controller, bar) {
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
      openControl(controller, path),
    );
  }
  const tree = iconButton("bar-action tree-toggle", "显示或隐藏文件树", "tree", () => controller.toggleTree());
  actions.append(tree);
  bar.replaceChildren(crumbs, actions);
  crumbs.scrollLeft = crumbs.scrollWidth;
}
