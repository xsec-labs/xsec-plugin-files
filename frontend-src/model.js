export const MAX_COMMENT_CHARACTERS = 32_768;
export const MAX_PREVIEW_LINES = 5_000;
export const MAX_SEARCH_RESULTS = 50;
const KILOBYTE = 1_024;
const MEGABYTE = KILOBYTE * KILOBYTE;

const IMAGE_EXTENSIONS = new Set(["bmp", "gif", "ico", "jpeg", "jpg", "png", "svg", "webp"]);
const MARKDOWN_EXTENSIONS = new Set(["md", "markdown"]);
// 与宿主 host.fs.open 的 default 允许的扩展名一致：只有这些才给“用默认程序打开”。
const DOCUMENT_EXTENSIONS = new Set(("7z bmp csv doc docx gif gz har htm html ini jpeg jpg json log markdown md mov mp3 mp4 odp ods odt "
  + "pcap pcapng pdf png ppt pptx rtf svg tar toml tsv txt wav webp xls xlsx xml yaml yml zip").split(" "));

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

export function listing(value) {
  if (!isObject(value) || !Array.isArray(value.files)) throw new Error("项目文件列表结果无效");
  return { entries: value.files.map(fileEntry), folderPath: typeof value.folder_path === "string" ? stripVerbatim(value.folder_path) : "" };
}

export function searchEntries(value) {
  if (!isObject(value) || !Array.isArray(value.entries)) throw new Error("搜索结果无效");
  return value.entries.filter((item) => item.relativePath).map((item) => ({
    name: item.name || baseName(item.relativePath),
    path: text(item.relativePath, "文件路径"),
    isDirectory: item.isDirectory === true,
    size: Number.isFinite(item.size) ? item.size : 0,
  }));
}

export function fileContent(value) {
  if (!isObject(value) || typeof value.content !== "string") throw new Error("文件读取结果无有效文本内容");
  return value.content;
}

export function openerList(value) {
  if (!isObject(value) || !Array.isArray(value.editors)) throw new Error("可用的打开方式结果无效");
  return {
    platform: String(value.platform ?? ""),
    editors: value.editors.map((item) => ({ id: text(item.id, "编辑器标识"), name: text(item.name, "编辑器名称"), folders: item.folders === true })),
  };
}

// Windows 上运行时给的是 \\?\C:\… 形式，复制和显示时去掉前缀。
export function stripVerbatim(path) {
  if (path.startsWith("\\\\?\\UNC\\")) return `\\\\${path.slice(8)}`;
  return path.startsWith("\\\\?\\") ? path.slice(4) : path;
}

export function absolutePath(folderPath, relative) {
  if (!relative) return folderPath;
  const separator = folderPath.includes("\\") ? "\\" : "/";
  const root = folderPath.endsWith(separator) ? folderPath.slice(0, -1) : folderPath;
  return `${root}${separator}${relative.split("/").join(separator)}`;
}

export function baseName(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function parentPath(path) {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

export function joinPath(directory, name) {
  return directory ? `${directory}/${name}` : name;
}

// ancestors("a/b/c") 返回 ["a", "a/b"]。
export function ancestors(path) {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"));
}

export function isInside(path, directory) {
  return path === directory || path.startsWith(`${directory}/`);
}

// 把 from（文件或目录）改名为 to 后，path 对应的新路径；不在 from 里时原样返回。
export function movedPath(path, from, to) {
  return isInside(path, from) ? `${to}${path.slice(from.length)}` : path;
}

export function extension(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function previewKind(name) {
  const ext = extension(name);
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  return MARKDOWN_EXTENSIONS.has(ext) ? "markdown" : "text";
}

export function opensWithDefaultApp(name) {
  return DOCUMENT_EXTENSIONS.has(extension(name));
}

export function previewLines(content) {
  const lines = content.split(/\r?\n/, MAX_PREVIEW_LINES + 1);
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return { lines: lines.slice(0, MAX_PREVIEW_LINES), truncated: lines.length > MAX_PREVIEW_LINES };
}

export function formatFileSize(size) {
  if (size < KILOBYTE) return `${size} B`;
  if (size < MEGABYTE) return `${(size / KILOBYTE).toFixed(size < KILOBYTE * 10 ? 1 : 0)} KB`;
  return `${(size / MEGABYTE).toFixed(1)} MB`;
}

export function checkName(value) {
  const name = value.trim();
  if (!name) throw new Error("名称不能为空");
  if (name === "." || name === ".." || /[/\\]/.test(name)) throw new Error("名称不能包含 / 或 \\，也不能是 . 或 ..");
  return name;
}

export function projectId(context) {
  const id = context?.workspace?.binding?.projectId;
  return typeof id === "string" ? id : "";
}

export function composerWritable(context) {
  return context?.workspace?.canAddComposerReference === true;
}

export function commentText(value) {
  const comment = text(value, "评论").trim();
  if (!comment || comment.length > MAX_COMMENT_CHARACTERS) throw new Error("评论内容无效");
  return comment;
}

export function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

export function platformWords(platform) {
  if (platform === "darwin") return { reveal: "在访达中显示", trash: "废纸篓", mod: "⌘", mac: true };
  if (platform === "windows") return { reveal: "在资源管理器中显示", trash: "回收站", mod: "Ctrl+", mac: false };
  return { reveal: "在文件管理器中显示", trash: "回收站", mod: "Ctrl+", mac: false };
}
