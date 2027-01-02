import { icon } from "./icons.js";

export function element(name, className, content) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

export function actionButton(className, label, onClick) {
  const button = element("button", className);
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.addEventListener("click", onClick);
  return button;
}

export function iconButton(className, label, iconName, onClick, size = 16) {
  const button = actionButton(`ui-button is-ghost is-icon ${className}`, label, onClick);
  button.title = label;
  button.append(icon(iconName, size));
  return button;
}

// 行内的错误提示条，可带一个重试按钮。
export function errorNotice(message, retry) {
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

// 占满内容区的状态：空、出错。actions 是 [文字, 回调]。
export function emptyPanel(message, { iconName = "folderOpen", detail = "", error = false, actions = [] } = {}) {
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

export function loadingPanel(rows = 8) {
  const panel = element("section", "ui-skeleton");
  panel.setAttribute("aria-busy", "true");
  panel.setAttribute("aria-label", "加载中");
  for (let index = 0; index < rows; index += 1) panel.append(element("span", ""));
  return panel;
}

// 右键菜单（含键盘的菜单键和 Shift+F10）。items 在触发时才生成。
export function onContextMenu(node, controller, items) {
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
