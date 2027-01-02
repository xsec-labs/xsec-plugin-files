const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

const iconPaths = {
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
  wrap: ["path:M4 6h16", "path:M4 12h13a3 3 0 0 1 0 6h-4", "path:M15 15l-2.5 3 2.5 3", "path:M4 18h5"],
};

// 文件类型图标：一页纸上按类型着色的字样。颜色类在 styles.js 里给亮、暗两套。
const fileTypes = [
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
  ["log txt csv tsv", "TXT", "gray"],
];
const fileTypeByExtension = new Map(fileTypes.flatMap(([names, label, tone]) => names.split(" ").map((name) => [name, { label, tone }])));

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

export function icon(name, size = 16) {
  const svg = baseSvg(size, "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("stroke-width", size <= 12 ? "2.5" : "1.75");
  for (const descriptor of iconPaths[name] ?? []) appendShape(svg, descriptor);
  return svg;
}

export function fileIcon(fileName, size = 16) {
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
