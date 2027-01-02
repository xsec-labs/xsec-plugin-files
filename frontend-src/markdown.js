// Markdown 预览：只用 DOM 节点拼出来，不经过 innerHTML，原文里的 HTML 按文字显示。
import { grammarFor, highlightInto } from "./highlight.js";
import { element } from "./view-utils.js";

const FENCE = /^\s{0,3}(```+|~~~+)\s*([\w+#.-]*)/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const INLINE = /(`+)([\s\S]*?)\1|!\[([^\]]*)\]\(\s*<?([^)\s>]*)>?[^)]*\)|\[((?:[^\]\\]|\\.)*)\]\(\s*<?([^)\s>]*)>?[^)]*\)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|\*([^*\s][^*]*?)\*|\b_([^_]+?)_\b|(https?:\/\/[^\s<>()"'`，。；）]+)|\\([\\`*_{}[\]()#+\-.!|>~])/g;
const MAX_DEPTH = 8;
const FENCE_LANGUAGES = { bash: "sh", shell: "sh", console: "sh", python: "py", javascript: "js", typescript: "ts", golang: "go", yml: "yaml" };

// hooks：link(target) 点链接时调用；image(src, img) 给本地图片填内容。
function inline(target, text, hooks, depth = 0) {
  let last = 0;
  const pattern = new RegExp(INLINE.source, "g");
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match.index > last) target.append(text.slice(last, match.index));
    last = pattern.lastIndex;
    const [all, tick, code, alt, imageSource, label, href, strong, strong2, strike, emphasis, emphasis2, url, escaped] = match;
    const nested = (name, body, className) => {
      const node = element(name, className);
      if (depth < MAX_DEPTH) inline(node, body, hooks, depth + 1);
      else node.textContent = body;
      target.append(node);
    };
    if (tick !== undefined) target.append(element("code", "md-code", code.trim() || code));
    else if (imageSource !== undefined) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(imageSource)) target.append(element("span", "md-missing", alt || imageSource));
      else {
        const image = element("img", "md-image");
        image.alt = alt;
        target.append(image);
        hooks.image(imageSource, image);
      }
    } else if (href !== undefined || url !== undefined) {
      const destination = href ?? url;
      const link = element("button", "md-link");
      link.type = "button";
      link.title = destination;
      if (label !== undefined && depth < MAX_DEPTH) inline(link, label, hooks, depth + 1);
      else link.textContent = label ?? destination;
      link.addEventListener("click", () => hooks.link(destination));
      target.append(link);
    } else if (strong ?? strong2) nested("strong", strong ?? strong2);
    else if (strike !== undefined) nested("del", strike);
    else if (emphasis ?? emphasis2) nested("em", emphasis ?? emphasis2);
    else if (escaped !== undefined) target.append(escaped);
    else target.append(all);
  }
  if (last < text.length) target.append(text.slice(last));
}

function cells(line) {
  return line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((cell) => cell.trim());
}

function startsBlock(line, next) {
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || LIST_ITEM.test(line) || QUOTE.test(line)
    || (line.includes("|") && next !== undefined && next.includes("-") && TABLE_DIVIDER.test(next));
}

function codeBlock(language, lines) {
  const pre = element("pre", "md-pre");
  const code = element("code", "");
  const name = language.toLowerCase();
  const grammar = name ? grammarFor(`x.${FENCE_LANGUAGES[name] ?? name}`) : null;
  lines.forEach((line, index) => {
    if (index) code.append("\n");
    highlightInto(code, line, grammar);
  });
  pre.append(code);
  return pre;
}

function list(lines, index, indent, hooks, depth) {
  const first = LIST_ITEM.exec(lines[index]);
  const ordered = /\d/.test(first[2]);
  const node = element(ordered ? "ol" : "ul");
  if (ordered) node.start = Number.parseInt(first[2], 10);
  let item = null;
  while (index < lines.length) {
    const match = LIST_ITEM.exec(lines[index]);
    if (match && match[1].length === indent) {
      if (/\d/.test(match[2]) !== ordered) break;
      item = element("li");
      let body = match[3];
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
    } else if (match && match[1].length > indent && item && depth < MAX_DEPTH) {
      const child = list(lines, index, match[1].length, hooks, depth + 1);
      item.append(child.node);
      index = child.index;
    } else if (!match && item && lines[index].trim() && lines[index].search(/\S/) > indent) {
      // 列表项的续行；缩进的代码块单独成块。
      const fence = FENCE.exec(lines[index].trim());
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
    } else if (!lines[index].trim() && LIST_ITEM.exec(lines[index + 1] ?? "")?.[1].length >= indent) {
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
    const fence = FENCE.exec(line);
    const heading = HEADING.exec(line);
    if (fence) {
      const body = [];
      for (index += 1; index < lines.length && !lines[index].trim().startsWith(fence[1]); index += 1) body.push(lines[index]);
      index += 1;
      target.append(codeBlock(fence[2], body));
    } else if (heading) {
      const node = element(`h${heading[1].length}`);
      inline(node, heading[2], hooks);
      target.append(node);
      index += 1;
    } else if (RULE.test(line)) {
      target.append(element("hr"));
      index += 1;
    } else if (QUOTE.test(line) && depth < MAX_DEPTH) {
      const body = [];
      for (; index < lines.length && QUOTE.test(lines[index]); index += 1) body.push(QUOTE.exec(lines[index])[1]);
      const quote = element("blockquote");
      blocks(quote, body, hooks, depth + 1);
      target.append(quote);
    } else if (LIST_ITEM.test(line)) {
      const result = list(lines, index, LIST_ITEM.exec(line)[1].length, hooks, depth);
      target.append(result.node);
      index = result.index;
    } else if (line.includes("|") && (lines[index + 1] ?? "").includes("-") && TABLE_DIVIDER.test(lines[index + 1])) {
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
      body.forEach((text, position) => {
        inline(paragraph, text.trim(), hooks);
        if (position < body.length - 1) paragraph.append(/\s{2}$|\\$/.test(text) ? element("br") : " ");
      });
      target.append(paragraph);
    }
  }
}

export function renderMarkdown(content, hooks) {
  const article = element("article", "markdown");
  blocks(article, content.split(/\r?\n/), hooks, 0);
  return article;
}

// resolveRelative 把 Markdown 里的相对链接换成项目内路径；离开项目时返回 null。
export function resolveRelative(fromDirectory, target) {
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
