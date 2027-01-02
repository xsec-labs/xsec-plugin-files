// 左侧预览区：代码（行号、高亮、行评论）、Markdown、图片，以及查找条。
import { grammarFor, highlightInto } from "./highlight.js";
import { icon } from "./icons.js";
import { renderMarkdown, resolveRelative } from "./markdown.js";
import { previewMenu } from "./menus.js";
import { MAX_PREVIEW_LINES, baseName, extension, parentPath, previewLines } from "./model.js";
import { actionButton, element, emptyPanel, iconButton, loadingPanel, onContextMenu } from "./view-utils.js";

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
  editor.addEventListener("submit", (event) => { event.preventDefault(); void controller.submitComment(lineNumber, code); });
  const hint = element("kbd", "", /mac/i.test(navigator.platform) ? "⌘ Enter 提交" : "Ctrl Enter 提交");
  hint.setAttribute("aria-hidden", "true");
  footer.append(hint, cancel, submit);
  editor.append(heading, input, footer);
  queueMicrotask(() => { if (input.isConnected) input.focus(); });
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
    const text = element("code", "");
    if (code) highlightInto(text, code, pattern);
    else text.textContent = " ";
    line.append(trigger, element("span", "line-number", String(lineNumber)), text);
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
        (image) => { node.src = `data:${image.mimeType};base64,${image.data}`; },
        () => { node.replaceWith(element("span", "md-missing", node.alt || source)); },
      );
    },
  });
  if (preview.truncated) article.append(truncatedNotice());
  return article;
}

function imageView(path, source) {
  const view = element("div", "image-view");
  const image = element("img", "");
  image.alt = baseName(path);
  const size = element("small", "");
  image.addEventListener("load", () => { size.textContent = `${image.naturalWidth} × ${image.naturalHeight}`; });
  image.src = source;
  view.append(image, size);
  return view;
}

function failedView(controller, path, message) {
  // 打开过不了预览的文件：首选的打开方式之外，总能在文件管理器里找到它。
  const preferred = controller.preferredOpener(path);
  const openers = controller.openersFor(path, false).filter((item) => item.id === preferred.id || item.id === "reveal");
  return emptyPanel("无法预览这个文件", {
    iconName: "file",
    detail: message,
    actions: [
      ["重试", () => void controller.loadDocument(path)],
      ...openers.map((opener) => [opener.label, () => void controller.openWith(path, opener.id)]),
    ],
  });
}

// 把匹配的文字包进 <mark>，返回全部 mark。
function markMatches(root, query) {
  const needle = query.toLowerCase();
  const marks = [];
  if (!needle) return marks;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement.closest(".line-number, .line-comment, .code-truncated") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (let node of nodes) {
    let at = node.data.toLowerCase().indexOf(needle);
    while (at >= 0 && marks.length < 2000) {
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
  input.addEventListener("input", () => { find.query = input.value; find.index = 0; search(); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") controller.closeFind();
    else if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      show(find.index + (event.shiftKey ? -1 : 1));
    }
  });
  bar.append(
    icon("search", 14), input, count,
    iconButton("find-action", "上一个", "chevronUp", () => show(find.index - 1), 14),
    iconButton("find-action", "下一个", "chevronDown", () => show(find.index + 1), 14),
    iconButton("find-action", "关闭查找", "close", () => controller.closeFind(), 14),
  );
  queueMicrotask(search);
  return bar;
}

export function createPreview(controller) {
  const pane = element("main", "preview-pane");
  const body = element("div", "preview-body");
  const scroll = new Map();
  let shown = "";
  body.tabIndex = -1;
  body.addEventListener("contextmenu", (event) => {
    // 输入框里保留系统菜单。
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
    // SVG 是图片也是文本；按图片预览。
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
    },
  };
}
