// 浮层：右键菜单、确认框、提示气泡。
import { icon } from "./icons.js";
import { actionButton, element } from "./view-utils.js";

const MARGIN = 8;

function menuNode(controller, menu) {
  const backdrop = element("div", "menu-backdrop");
  backdrop.addEventListener("pointerdown", (event) => { if (event.target === backdrop) controller.closeMenu(); });
  backdrop.addEventListener("contextmenu", (event) => { event.preventDefault(); controller.closeMenu(); });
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
  // 放进页面后量出尺寸，超出边缘时向回收。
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
  dialog.addEventListener("keydown", (event) => { if (event.key === "Escape") controller.closeConfirm(false); });
  backdrop.append(dialog);
  queueMicrotask(() => { if (cancel.isConnected) cancel.focus(); });
  return backdrop;
}

export function createOverlay(controller) {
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
      toast.replaceChildren(...(state.toast ? [icon(state.toast.isError ? "alert" : "check", 16), element("span", "", state.toast.message)] : []));
    },
  };
}
