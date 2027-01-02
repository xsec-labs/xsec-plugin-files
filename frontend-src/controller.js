// 项目文件页的状态和动作。界面在 view.js 里按区域重画，这里改完状态后说明哪些区域变了。
import {
  absolutePath, ancestors, baseName, checkName, commentText, composerWritable, errorText, fileContent, isInside, joinPath,
  listing, movedPath, openerList, opensWithDefaultApp, parentPath, platformWords, previewKind, projectId, searchEntries,
} from "./model.js";
import { createView } from "./view.js";

const SEARCH_DELAY_MS = 200;
const TOAST_MS = 2_600;
const MAX_RESTORED_TABS = 12;

function initialState() {
  return {
    // 目录树
    directories: new Map(), loading: new Set(), directoryErrors: new Map(), expanded: new Set(), focused: "",
    folderPath: "", projectName: "",
    // 筛选
    query: "", results: null, searching: false, searchError: "",
    // 页签：{ path, name, pinned }，内容按路径缓存
    tabs: [], active: "", documents: new Map(),
    // 行内编辑：改名 { mode: "rename", path } 或新建 { mode: "create", directory, isDirectory }，value 是输入框的内容
    edit: null,
    comment: "", commentLine: null, submittingComment: false,
    find: null,
    // 外观
    treeHidden: false, treeWidth: 260, wrap: true, sources: new Set(),
    platform: "", editors: [], opener: "",
    menu: null, confirm: null, toast: null,
  };
}

export class ProjectFilesController {
  constructor(api, storage) {
    this.api = api;
    this.storage = storage;
    this.state = initialState();
    this.project = null;
    this.composerWritable = false;
    // 换项目或销毁时加一，在途请求的结果因此作废。
    this.revision = 0;
    this.requests = new Map();
    this.view = null;
    this.searchTimer = 0;
    this.toastTimer = 0;
  }

  async mount(root, context) {
    this.view = createView(root, this);
    console.info("project-files.mount", { composerWritable: composerWritable(context), projectBound: Boolean(projectId(context)) });
    this.applyContext(context);
    this.onVisible = () => { if (document.visibilityState === "visible") void this.refresh({ quiet: true }); };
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
      opener: state.opener,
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
      // 名字只是路径栏的第一段，读不到时用文件夹名。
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
        // 静默刷新时目录没了：收起它。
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
    const directories = [...ancestors(path), ...(expand && path ? [path] : [])];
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
      // 单击打开的是预览页签，下一次单击替换它；双击固定。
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

  async copy(text, what) {
    await this.run("复制", async () => {
      await this.api.copy(text);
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
    const unchanged = !edit.value.trim() || (edit.mode === "rename" && edit.value === baseName(edit.path));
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
      run: () => this.trash(path),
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
}
