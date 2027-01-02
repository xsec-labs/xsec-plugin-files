// 右键菜单和“打开”下拉的内容。菜单项：{ label, icon?, hint?, danger?, disabled?, run }，"-" 是分隔线。
const separator = "-";

function openItems(controller, path, isDirectory, options) {
  return controller.openersFor(path, isDirectory).map((opener) => ({
    label: opener.label,
    icon: opener.icon,
    run: () => void controller.openWith(path, opener.id, options),
  }));
}

function copyItems(controller, path) {
  const words = controller.words();
  const items = [
    { label: "复制路径", icon: "copy", hint: words.mac ? "⌘C" : "Ctrl+C", run: () => void controller.copyPath(path) },
    { label: "复制相对路径", run: () => void controller.copyRelativePath(path) },
  ];
  if (path) items.push({ label: "复制名称", run: () => void controller.copy(path.slice(path.lastIndexOf("/") + 1), "名称") });
  return items;
}

function composerItem(controller, path, isDirectory) {
  return {
    label: "添加到会话",
    icon: "at",
    disabled: !controller.composerWritable,
    run: () => void controller.addPath(path, isDirectory),
  };
}

function changeItems(controller, path, isDirectory) {
  const words = controller.words();
  return [
    { label: "重命名", icon: "pencil", hint: "F2", run: () => void controller.startRename(path) },
    {
      label: `移到${words.trash}`, icon: "trash", danger: true, hint: words.mac ? "⌘⌫" : "Delete",
      run: () => controller.askTrash(path, isDirectory),
    },
  ];
}

function createItems(controller, directory) {
  return [
    { label: "新建文件", icon: "filePlus", run: () => void controller.startCreate(directory, false) },
    { label: "新建文件夹", icon: "folderPlus", run: () => void controller.startCreate(directory, true) },
  ];
}

export function entryMenu(controller, entry) {
  const { path, isDirectory } = entry;
  if (isDirectory) {
    return [
      ...createItems(controller, path), separator,
      ...openItems(controller, path, true), separator,
      composerItem(controller, path, true), ...copyItems(controller, path), separator,
      ...changeItems(controller, path, true), separator,
      { label: "刷新", icon: "refresh", run: () => void controller.loadDirectory(path) },
    ];
  }
  return [
    { label: "打开", icon: "file", run: () => void controller.openFile(path, { pin: true }) }, separator,
    ...openItems(controller, path, false), separator,
    composerItem(controller, path, false), ...copyItems(controller, path), separator,
    ...changeItems(controller, path, false),
  ];
}

export function rootMenu(controller) {
  return [
    ...createItems(controller, ""), separator,
    ...openItems(controller, "", true), separator,
    ...copyItems(controller, ""), separator,
    { label: "全部折叠", icon: "collapse", run: () => controller.collapseAll() },
    { label: "刷新", icon: "refresh", run: () => void controller.refresh() },
  ];
}

export function tabMenu(controller, path) {
  const others = controller.state.tabs.map((tab) => tab.path).filter((item) => item !== path);
  return [
    { label: "关闭", icon: "close", run: () => controller.closeTabs([path]) },
    { label: "关闭其他", disabled: !others.length, run: () => controller.closeTabs(others) },
    { label: "全部关闭", run: () => controller.closeTabs([path, ...others]) }, separator,
    { label: "在文件树中定位", icon: "tree", run: () => void controller.reveal(path) }, separator,
    ...entryMenu(controller, { path, isDirectory: false }).slice(2),
  ];
}

// 预览区右上角“打开”的下拉：选过的方式记下来，成为按钮的默认动作。
export function openMenu(controller, path) {
  return openItems(controller, path, false, { remember: true });
}

export function previewMenu(controller, path, selection) {
  return [
    ...(selection ? [{ label: "复制", icon: "copy", hint: controller.words().mac ? "⌘C" : "Ctrl+C", run: () => void controller.copy(selection, "所选内容") }, separator] : []),
    { label: "在文件中查找", icon: "search", hint: controller.words().mac ? "⌘F" : "Ctrl+F", run: () => controller.openFind() },
    { label: controller.state.wrap ? "取消自动换行" : "自动换行", icon: "wrap", run: () => controller.toggleWrap() }, separator,
    ...entryMenu(controller, { path, isDirectory: false }).slice(2),
  ];
}
