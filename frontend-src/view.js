// 页面骨架：页签、路径栏、预览和文件树。各区域单独重画，输入框和滚动位置因此不丢。
import { renderBar, renderTabs } from "./header-view.js";
import { createOverlay } from "./overlay-view.js";
import { createPreview } from "./preview-view.js";
import { styles } from "./styles.js";
import { createTree } from "./tree-view.js";
import { element, emptyPanel } from "./view-utils.js";

// 窄于这个宽度时，预览和文件树只显示一个。
export const NARROW_WIDTH = 600;
const MIN_TREE_WIDTH = 180;
const MIN_PREVIEW_WIDTH = 280;
const REGIONS = ["tabs", "bar", "preview", "tree", "layout", "overlay"];

export function createView(root, controller) {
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
  // 窄屏时当前显示哪一边。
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
  // 没有自己菜单的地方不弹系统菜单（它的“重新载入”会丢掉页面状态）；输入框保留。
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
        else if (name === "bar") { renderBar(controller, bar); layout(); }
        else if (name === "preview") preview.render();
        else if (name === "tree") tree.render();
        else if (name === "layout") layout();
        else overlay.render();
      }
    },
    rememberScroll: (path) => preview.rememberScroll(path),
    focusFind: () => preview.focusFind(),
    setFilter: (value) => tree.setFilter(value),
    showTree() { narrowPane = "tree"; layout(); },
    showPreview() { narrowPane = "preview"; layout(); },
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
    },
  };
}
